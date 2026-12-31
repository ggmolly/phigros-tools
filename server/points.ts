import { and, desc, eq, gt, isNotNull, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { catalogSong, constantOf } from "../src/catalog";
import { Mod, type ReplayHeader, totalOf } from "../src/coo";
import { chartRks, pointsOf } from "../src/metrics";
import { type PlayerProfile, statusOf } from "../src/plays";
import { topics } from "../src/topics";
import { db, lock, type Tx } from "./db";
import { known } from "./game";
import { announce } from "./queue";
import * as t from "./schema";

const { bests, fan_bests, fan_charts, fan_modded, fan_replays, fanText, modded, players, replays } =
  t;

type Paid = PlayerProfile["paid"][number];

// the modifiers a play ranks with: Sudden Death and Perfect change neither the chart nor the score, so a play with
// only them counts as one without, as `phigrospp.modifiers.ranked` in the game
export const rankedMods = (mods: number) => mods & ~(Mod.SD | Mod.PF);

// the fan charts that pay points: shown, and worth something
export const paying = and(eq(fan_charts.hidden, false), gt(fan_charts.worth, 0));

const constant = (song: string, level: string) => {
  const found = catalogSong(song)!;
  return found.unranked ? 0 : (constantOf(found, level) ?? 0);
};

const accuracyOf = (header: AnyPgColumn) => sql`(${header}->>'accuracy')::float`;

// what pays a player points: on each chart their best value, with modifiers or without, the best first. each is
// valued like an RKS chart on the chart's worth times what its modifiers make of it. a chart's best score is
// valued, or the verified replay of their best accuracy on it, when that's worth more
export async function paid(q: Tx | typeof db, key: Uint8Array): Promise<Paid[]> {
  const [plain, mods, fans, fansModded, sharpest, sharpestFans] = [
    await q
      .select({
        best: bests,
        status: replays.status,
        outdated: replays.outdated,
        timing: replays.timing,
      })
      .from(bests)
      .leftJoin(replays, eq(replays.sha256, bests.sha256))
      .where(and(eq(bests.key, key), eq(bests.scope, 0), known(bests.song))),
    await q
      .select({
        best: modded,
        score: replays.score,
        timing: replays.timing,
        outdated: replays.outdated,
      })
      .from(modded)
      .innerJoin(replays, eq(replays.sha256, modded.sha256))
      .where(and(eq(modded.key, key), isNotNull(modded.factor), known(modded.song))),
    await q
      .select({
        best: fan_bests,
        timing: fan_replays.timing,
        outdated: fan_replays.outdated,
        chart: fanText,
      })
      .from(fan_bests)
      .innerJoin(fan_replays, eq(fan_replays.sha256, fan_bests.sha256))
      .innerJoin(fan_charts, eq(fan_charts.hash, fan_replays.hash))
      .where(and(eq(fan_bests.key, key), paying)),
    await q
      .select({
        best: fan_modded,
        score: fan_replays.score,
        timing: fan_replays.timing,
        outdated: fan_replays.outdated,
        chart: fanText,
      })
      .from(fan_modded)
      .innerJoin(fan_replays, eq(fan_replays.sha256, fan_modded.sha256))
      .innerJoin(fan_charts, eq(fan_charts.hash, fan_replays.hash))
      .where(and(eq(fan_modded.key, key), isNotNull(fan_modded.factor), paying)),
    await q
      .selectDistinctOn([replays.song, replays.level, replays.mods], {
        song: replays.song,
        level: replays.level,
        mods: replays.mods,
        sha256: replays.sha256,
        header: replays.header,
        timing: replays.timing,
        outdated: replays.outdated,
      })
      .from(replays)
      .where(and(eq(replays.key, key), eq(replays.status, "verified"), known(replays.song)))
      .orderBy(replays.song, replays.level, replays.mods, desc(accuracyOf(replays.header))),
    await q
      .selectDistinctOn([fan_charts.board, sql`${fan_replays.header}->>'mods'`], {
        sha256: fan_replays.sha256,
        header: fan_replays.header,
        timing: fan_replays.timing,
        outdated: fan_replays.outdated,
        chart: fanText,
      })
      .from(fan_replays)
      .innerJoin(fan_charts, eq(fan_charts.hash, fan_replays.hash))
      .where(and(eq(fan_replays.key, key), eq(fan_replays.status, "verified"), paying))
      .orderBy(
        fan_charts.board,
        sql`${fan_replays.header}->>'mods'`,
        desc(accuracyOf(fan_replays.header)),
      ),
  ];
  // what each set of modifiers makes of a chart's worth, as the modded boards keep it
  const factors = new Map([
    ...mods.map(({ best }) => [`${best.song}\t${best.level}\t${best.mods}`, best.factor] as const),
    ...fansModded.map(({ best, chart }) => [`${chart.board}\t${best.mods}`, best.factor] as const),
  ]);
  const replayed = (
    {
      sha256,
      header,
      timing,
      outdated,
    }: { sha256: string; header: ReplayHeader; timing: number | null; outdated: boolean },
    worth: number,
  ) => ({
    score: header.score,
    mods: header.mods,
    total: totalOf(header.score, header.mods),
    accuracy: header.accuracy,
    timing,
    fc: header.bad + header.miss === 0,
    date: header.date * 1000,
    replay: sha256,
    status: statusOf("verified", outdated),
    rks: chartRks(header.accuracy, worth),
    counted: 0,
  });
  const played = (
    best: {
      score: number;
      accuracy: number;
      fc: boolean;
      played: number | null;
      sha256: string | null;
    },
    timing: number | null,
    outdated: boolean | null,
    worth: number,
  ) => ({
    score: best.score,
    mods: 0,
    total: best.score,
    accuracy: best.accuracy,
    timing,
    fc: best.fc,
    date: best.played,
    replay: best.sha256,
    status: statusOf("verified", outdated),
    rks: chartRks(best.accuracy, worth),
    counted: 0,
  });
  const all: Paid[] = [
    ...plain.map(({ best, status, outdated, timing }) => ({
      ...played(best, timing, outdated, constant(best.song, best.level)),
      song: best.song,
      level: best.level,
      status: statusOf(status, outdated),
    })),
    ...mods.map(({ best, score, timing, outdated }) => ({
      ...played(best, timing, outdated, constant(best.song, best.level) * best.factor!),
      song: best.song,
      level: best.level,
      score,
      mods: best.mods,
    })),
    ...fans.map(({ best, timing, outdated, chart }) => ({
      ...played(best, timing, outdated, chart.worth!),
      song: `${chart.site}-${chart.chart}`,
      level: chart.level,
      fan: chart,
    })),
    ...fansModded.map(({ best, score, timing, outdated, chart }) => ({
      ...played(best, timing, outdated, chart.worth! * best.factor!),
      song: `${chart.site}-${chart.chart}`,
      level: chart.level,
      score,
      mods: best.mods,
      fan: chart,
    })),
    ...sharpest.flatMap((play) => {
      const mods = rankedMods(play.mods);
      const factor = mods ? factors.get(`${play.song}\t${play.level}\t${mods}`) : 1;
      return factor
        ? [
            {
              ...replayed(play, constant(play.song, play.level) * factor),
              song: play.song,
              level: play.level,
            },
          ]
        : [];
    }),
    ...sharpestFans.flatMap((play) => {
      const { chart } = play;
      const mods = rankedMods(play.header.mods);
      const factor = mods ? factors.get(`${chart.board}\t${mods}`) : 1;
      return factor
        ? [
            {
              ...replayed(play, chart.worth! * factor),
              song: `${chart.site}-${chart.chart}`,
              level: chart.level,
              fan: chart,
            },
          ]
        : [];
    }),
  ];
  const best = new Map<string, Paid>();
  for (const play of all) {
    const chart = play.fan ? play.fan.board : `${play.song}\t${play.level}`;
    if (play.rks > (best.get(chart)?.rks ?? 0)) best.set(chart, play);
  }
  return [...best.values()].sort((a, b) => b.rks - a.rks);
}

export async function updatePoints(tx: Tx, key: Uint8Array) {
  const points = pointsOf((await paid(tx, key)).map((play) => play.rks));
  const [row] = await tx
    .update(players)
    .set({ points })
    .where(eq(players.key, key))
    .returning({ moved: sql<boolean>`old.points <> new.points` });
  return !!row?.moved;
}

// everyone's points again: what charts are worth changed
export async function repoint() {
  for (const { key } of await db.select({ key: players.key }).from(players))
    await db.transaction(async (tx) => {
      await lock(tx, key);
      await updatePoints(tx, key);
    });
  void announce(topics.ranking);
}
