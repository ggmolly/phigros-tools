import { mkdirSync } from "node:fs";
import { and, count, desc, eq, gt, like, lt, lte, or, type SQL, sql } from "drizzle-orm";
import { type AnyPgColumn, alias } from "drizzle-orm/pg-core";
import { type ReplayHeader, totalOf } from "../src/coo";
import { calculateRanking, songsOf } from "../src/metrics";
import type {
  Board,
  ChartCount,
  ChartPlays,
  PlayerRanking,
  PlayStatus,
  ReplayInfo,
} from "../src/plays";
import { topics } from "../src/topics";
import { cached, whenChanged } from "./cache";
import { db, lock, type Tx, taking } from "./db";
import { chartOf, known } from "./game";
import { fold, NAME, setPoints, setRks } from "./players";
import { announce } from "./queue";
import * as t from "./schema";

export const REPLAY_DIR = "./data/replays";
mkdirSync(REPLAY_DIR, { recursive: true });

const { bests, declared, modded, players, replays } = t;

type Played = Record<"key" | "song" | "level" | "score" | "mods", AnyPgColumn>;

// the verified replay of the same result, when the player uploaded one
const proof = alias(replays, "proof");
export const proven = (play: Played) =>
  db
    .select({ sha256: proof.sha256 })
    .from(proof)
    .where(
      and(
        eq(proof.key, play.key),
        eq(proof.song, play.song),
        eq(proof.level, play.level),
        eq(proof.score, play.score),
        eq(proof.mods, play.mods),
        eq(proof.status, "verified"),
      ),
    )
    .limit(1);

// a replay tying a best's score takes its place with a better timing accuracy, which the worker sets before counting it
export const sharper = (
  best: { score: AnyPgColumn; sha256: AnyPgColumn },
  of: typeof replays | typeof t.fan_replays,
) => {
  const timing = (sha256: SQL) =>
    sql`(select ${of.timing} from ${of} where ${of.sha256} = ${sha256})`;
  return sql`(excluded.score = ${best.score}
    and ${timing(sql`excluded.sha256`)} > coalesce(${timing(sql`${best.sha256}`)}, -1))`;
};

// ties rank by timing accuracy, imported records and replays without one last
export const byTiming = (timing: AnyPgColumn) => sql`${timing} desc nulls last`;

// 0 counts verified replays and imported records, 1 verified replays only
type Scope = 0 | 1;

interface Best {
  song: string;
  level: string;
  score: number;
  accuracy: number;
  fc: boolean;
  played: number | null;
  // both null for an imported record
  sha256: string | null;
}

export const chartKey = (of: { song: string; level: string }) => `${of.song}\t${of.level}`;

// a record no higher than the declared one is the rebuilt save sent back by the game, so it counts for nothing
// returns the charts whose scope 0 best was raised, each chart must be given once
export async function raiseBests(tx: Tx, key: Uint8Array, given: Best[]) {
  const typed = new Map(
    (await tx.select().from(declared).where(eq(declared.key, key))).map((d) => [
      chartKey(d),
      d.score,
    ]),
  );
  const counted = given.filter(
    (best) => best.sha256 || (typed.get(chartKey(best)) ?? -1) < best.score,
  );
  if (!counted.length) return [];
  const reached = counted.filter((best) => typed.has(chartKey(best)));
  if (reached.length)
    await tx
      .delete(declared)
      .where(
        and(
          eq(declared.key, key),
          or(
            ...reached.map((best) =>
              and(
                eq(declared.song, best.song),
                eq(declared.level, best.level),
                lte(declared.score, best.score),
              ),
            ),
          ),
        ),
      );
  const created = Date.now();
  // a replay of the same score also replaces an imported record, or one of a worse timing
  const raise = (scope: Scope, rows: Best[]) =>
    tx
      .insert(bests)
      .values(rows.map((best) => ({ ...best, key, scope, created })))
      .onConflictDoUpdate({
        target: [bests.key, bests.song, bests.level, bests.scope],
        set: {
          ...taking(bests, "score", "accuracy", "fc", "played", "sha256"),
          created: sql`case when excluded.score > ${bests.score} then excluded.created else ${bests.created} end`,
        },
        setWhere: sql`excluded.score > ${bests.score}
          or (excluded.score = ${bests.score} and ${bests.sha256} is null and excluded.sha256 is not null)
          or ${sharper(bests, replays)}`,
      })
      .returning({ song: bests.song, level: bests.level });
  const raised = await raise(0, counted);
  const proven = counted.filter((best) => best.sha256);
  if (proven.length) await raise(1, proven);
  return raised;
}

// counted like the game: best 27 plus the 3 best Phi charts. `charts` holds every best with its value
const rankingOf = async (tx: Tx, key: Uint8Array) =>
  calculateRanking(
    {
      songs: songsOf(
        await tx
          .select()
          .from(bests)
          .where(and(eq(bests.key, key), eq(bests.scope, 0))),
      ),
    },
    "b30",
  );

export const updatePoints = async (tx: Tx, key: Uint8Array) =>
  setPoints(
    tx,
    key,
    (await rankingOf(tx, key)).charts.map((chart) => chart.rks),
  );

export async function updateRks(tx: Tx, key: Uint8Array) {
  const ranked = await rankingOf(tx, key);
  const pointed = await setPoints(
    tx,
    key,
    ranked.charts.map((chart) => chart.rks),
  );
  return (await setRks(tx, key, ranked.rankingScore)) || pointed;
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

export async function addReplay(
  sha256: string,
  play: string,
  key: Uint8Array,
  song: string,
  header: ReplayHeader,
) {
  await db
    .insert(replays)
    .values({
      sha256,
      play,
      key,
      song,
      level: header.difficulty,
      score: header.score,
      game: header.game,
      header,
      created: Date.now(),
      mods: header.mods,
    })
    .onConflictDoNothing();
}

// a replay with modifiers is no game record, so it only counts on the modded board
export async function countReplay(
  tx: Tx,
  { sha256, key, song, level }: { sha256: string; key: Uint8Array; song: string; level: string },
  header: ReplayHeader,
) {
  const { score, accuracy, mods } = header;
  const best = { key, song, level, accuracy, sha256, fc: header.bad + header.miss === 0 };
  const played = header.date * 1000;
  if (mods) {
    await tx
      .insert(modded)
      .values({ ...best, mods, score: totalOf(score, mods), played, created: Date.now() })
      .onConflictDoUpdate({
        target: [modded.key, modded.song, modded.level, modded.mods],
        set: taking(modded, "score", "accuracy", "fc", "played", "sha256", "created"),
        setWhere: sql`excluded.score > ${modded.score} or ${sharper(modded, replays)}`,
      });
    return { raised: false, moved: false };
  }
  const raised = await raiseBests(tx, key, [{ ...best, score, played }]);
  return { raised: raised.length > 0, moved: await updateRks(tx, key) };
}

export async function playedBy(play: string) {
  const [row] = await db
    .select({ sha256: replays.sha256, key: replays.key })
    .from(replays)
    .where(eq(replays.play, play));
  return row;
}

// a pending replay isn't cached, as the worker's verdict changes it
export async function replayInfo(sha256: string) {
  const info = await infoOf(sha256);
  if (info?.status === "pending") infoOf.drop((of) => of === sha256);
  return info;
}

// what a replay's header tells of its play
export const told = (header: ReplayHeader, mods: number) => ({
  date: header.date * 1000,
  score: header.score,
  mods,
  total: totalOf(header.score, mods),
  accuracy: header.accuracy,
  fc: header.bad + header.miss === 0,
  maxcombo: header.maxcombo,
  perfect: header.perfect,
  good: header.good,
  bad: header.bad,
  miss: header.miss,
  phigrospp: header.phigrospp,
  // headers stored before version 8 have none
  skin: header.skin ?? "",
});

export const infoOf = cached(async (sha256: string): Promise<ReplayInfo | undefined> => {
  const [row] = await db
    .select({ replay: replays, player: NAME })
    .from(replays)
    .innerJoin(players, eq(players.key, replays.key))
    .where(eq(replays.sha256, sha256));
  if (!row) return undefined;
  const { header, song, level, status, timing, mods } = row.replay;
  return {
    ...told(header, mods),
    player: row.player,
    song,
    level,
    chart: chartOf(song, level, header),
    status: status as ReplayInfo["status"],
    timing,
  };
});

// `modded` is typed as `bests` here, the queries only use columns both tables have
const BOARDS = [
  { b: bests, scoped: eq(bests.scope, 0) },
  { b: bests, scoped: eq(bests.scope, 1) },
  { b: modded as unknown as typeof bests, scoped: undefined },
];
export const listed = eq(players.unlisted, false);

export const chartPlays = cached(async function chartPlays(
  board: Board,
  song: string,
  level: string,
  limit: number,
  offset: number,
): Promise<ChartPlays> {
  const { b, scoped } = BOARDS[board]!;
  const on = and(scoped, eq(b.song, song), eq(b.level, level), listed);
  const [rows, [total]] = await Promise.all([
    db
      .select({
        sha256: b.sha256,
        score: sql<number>`coalesce(${replays.score}, ${b.score})`,
        total: b.score,
        mods: sql<number>`coalesce(${replays.mods}, 0)`,
        accuracy: b.accuracy,
        fc: b.fc,
        played: b.played,
        status: replays.status,
        timing: replays.timing,
        player: NAME,
      })
      .from(b)
      .leftJoin(replays, eq(replays.sha256, b.sha256))
      .innerJoin(players, eq(players.key, b.key))
      .where(on)
      .orderBy(desc(b.score), byTiming(replays.timing), b.played, b.created)
      .limit(limit)
      .offset(offset),
    db.select({ count: count() }).from(b).innerJoin(players, eq(players.key, b.key)).where(on),
  ]);
  const plays = rows.map((row, index) => ({
    id: row.sha256 ?? `imported:${row.player.id}`,
    replay: row.sha256,
    rank: offset + index + 1,
    player: row.player,
    score: row.score,
    mods: row.mods,
    total: row.total,
    accuracy: row.accuracy,
    timing: row.timing,
    fc: row.fc,
    status: (row.status ?? "imported") as PlayStatus,
    date: row.played,
  }));
  return { count: total!.count, plays };
});

// as chartPlays ranks: by score, then timing accuracy
export async function placeOf(
  tx: Tx,
  song: string,
  level: string,
  score: number,
  timing: number | null,
) {
  const [{ above }] = await tx
    .select({ above: count() })
    .from(bests)
    .innerJoin(players, eq(players.key, bests.key))
    .leftJoin(replays, eq(replays.sha256, bests.sha256))
    .where(
      and(
        eq(bests.scope, 0),
        eq(bests.song, song),
        eq(bests.level, level),
        or(gt(bests.score, score), and(eq(bests.score, score), gt(replays.timing, timing ?? -1))),
        listed,
      ),
    );
  return above + 1;
}

export async function chartPlace(tx: Tx, key: Uint8Array, song: string, level: string) {
  const [mine] = await tx
    .select({ score: bests.score, timing: replays.timing })
    .from(bests)
    .leftJoin(replays, eq(replays.sha256, bests.sha256))
    .where(
      and(eq(bests.key, key), eq(bests.song, song), eq(bests.level, level), eq(bests.scope, 0)),
    );
  return (
    mine && { score: mine.score, place: await placeOf(tx, song, level, mine.score, mine.timing) }
  );
}

export const PASSED = 1000; // a first play may pass a whole ranking, only so many hear of it

// `from` is -1 when the player had no best
export function passedBy(tx: Tx, song: string, level: string, from: number, to: number) {
  return tx
    .select({ key: bests.key, score: bests.score })
    .from(bests)
    .innerJoin(players, eq(players.key, bests.key))
    .where(
      and(
        eq(bests.scope, 0),
        eq(bests.song, song),
        eq(bests.level, level),
        gt(bests.score, from),
        lt(bests.score, to),
        listed,
      ),
    )
    .orderBy(desc(bests.score))
    .limit(PASSED);
}

function ranked(by: "rks" | "points", everyone = false) {
  const score = players[by];
  return db
    .select({
      key: players.key,
      fold: players.fold,
      ...NAME,
      unlisted: players.unlisted,
      rks: sql<number>`${players.rks}`.as("rks"),
      points: sql<number>`${players.points}`.as("points"),
      rank: sql<number>`(row_number() over (order by ${score} desc, ${players.rks_at}, ${players.key}))::int`.as(
        "rank",
      ),
    })
    .from(players)
    .where(and(gt(score, 0), everyone ? undefined : listed))
    .as("ranked");
}

export const playerRanking = cached(async function playerRanking(
  limit: number,
  offset: number,
  search: string,
  everyone: boolean,
  by: "rks" | "points",
): Promise<PlayerRanking> {
  const [name = "", number = ""] = search.trim().split("#");
  const wanted = Number.parseInt(number, 10) || 0;
  const all = ranked(by, everyone);
  const matching = (of: { fold: AnyPgColumn; number: AnyPgColumn }) =>
    and(
      like(of.fold, `%${fold(name).replace(/[\\%_]/g, "\\$&")}%`),
      wanted ? eq(of.number, wanted) : undefined,
    );
  const [rows, [total]] = await Promise.all([
    db.select().from(all).where(matching(all)).orderBy(all.rank).limit(limit).offset(offset),
    db
      .select({ count: count() })
      .from(players)
      .where(and(gt(players[by], 0), everyone ? undefined : listed, matching(players))),
  ]);
  const listing = rows.map(({ rank, rks, points, id, name, number, avatar, unlisted }) => ({
    rank,
    player: { id, name, number, avatar },
    rks,
    points,
    ...(unlisted && { unlisted }),
  }));
  return { count: total!.count, players: listing };
});

// names and listings show on rankings and boards (announced by server/routes/api/profile.put.ts)
whenChanged("ranking", () => {
  playerRanking.clear();
  chartPlays.clear();
  infoOf.clear();
});
whenChanged("chart:", (chart) =>
  chartPlays.drop((_board, song, level) => `${song}:${level}` === chart),
);

// cached for a minute, as it reads every best
export const chartCounts = cached(
  async (board: Board): Promise<ChartCount[]> => {
    const { b, scoped } = BOARDS[board]!;
    return db
      .select({ song: b.song, level: b.level, count: count() })
      .from(b)
      .innerJoin(players, eq(players.key, b.key))
      .where(and(scoped, listed, known(b.song)))
      .groupBy(b.song, b.level)
      .orderBy(desc(count()), b.song, b.level);
  },
  { ttl: 60_000, always: true },
);
