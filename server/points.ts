import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import { catalogSong, constantOf } from "../src/catalog";
import { chartRks, pointsOf } from "../src/metrics";
import type { PlayerProfile, PlayStatus } from "../src/plays";
import { topics } from "../src/topics";
import { db, lock, type Tx } from "./db";
import { known } from "./game";
import { announce } from "./queue";
import * as t from "./schema";

const { bests, fan_bests, fan_charts, fan_modded, fan_replays, fanText, modded, players, replays } =
  t;

type Paid = PlayerProfile["paid"][number];

// the fan charts that pay points: shown, and worth something
export const paying = and(eq(fan_charts.hidden, false), gt(fan_charts.worth, 0));

const constant = (song: string, level: string) => {
  const found = catalogSong(song)!;
  return found.unranked ? 0 : (constantOf(found, level) ?? 0);
};

// what pays a player points: on each chart their best value, with modifiers or without, the best first. each is
// valued like an RKS chart on the chart's worth times what its modifiers make of it
export async function paid(q: Tx | typeof db, key: Uint8Array): Promise<Paid[]> {
  const [plain, mods, fans, fansModded] = [
    await q
      .select({ best: bests, status: replays.status, timing: replays.timing })
      .from(bests)
      .leftJoin(replays, eq(replays.sha256, bests.sha256))
      .where(and(eq(bests.key, key), eq(bests.scope, 0), known(bests.song))),
    await q
      .select({ best: modded, score: replays.score, timing: replays.timing })
      .from(modded)
      .innerJoin(replays, eq(replays.sha256, modded.sha256))
      .where(and(eq(modded.key, key), isNotNull(modded.factor), known(modded.song))),
    await q
      .select({ best: fan_bests, timing: fan_replays.timing, chart: fanText })
      .from(fan_bests)
      .innerJoin(fan_replays, eq(fan_replays.sha256, fan_bests.sha256))
      .innerJoin(fan_charts, eq(fan_charts.hash, fan_replays.hash))
      .where(and(eq(fan_bests.key, key), paying)),
    await q
      .select({
        best: fan_modded,
        score: fan_replays.score,
        timing: fan_replays.timing,
        chart: fanText,
      })
      .from(fan_modded)
      .innerJoin(fan_replays, eq(fan_replays.sha256, fan_modded.sha256))
      .innerJoin(fan_charts, eq(fan_charts.hash, fan_replays.hash))
      .where(and(eq(fan_modded.key, key), paying)),
  ];
  const played = (
    best: {
      score: number;
      accuracy: number;
      fc: boolean;
      played: number | null;
      sha256: string | null;
    },
    timing: number | null,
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
    status: "verified" as PlayStatus,
    rks: chartRks(best.accuracy, worth),
    counted: false,
  });
  const all: Paid[] = [
    ...plain.map(({ best, status, timing }) => ({
      ...played(best, timing, constant(best.song, best.level)),
      song: best.song,
      level: best.level,
      status: (status ?? "imported") as PlayStatus,
    })),
    ...mods.map(({ best, score, timing }) => ({
      ...played(best, timing, constant(best.song, best.level) * best.factor!),
      song: best.song,
      level: best.level,
      score,
      mods: best.mods,
    })),
    ...fans.map(({ best, timing, chart }) => ({
      ...played(best, timing, chart.worth!),
      song: `${chart.site}-${chart.chart}`,
      level: chart.level,
      fan: chart,
    })),
    ...fansModded.map(({ best, score, timing, chart }) => ({
      ...played(best, timing, chart.worth! * best.factor),
      song: `${chart.site}-${chart.chart}`,
      level: chart.level,
      score,
      mods: best.mods,
      fan: chart,
    })),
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
