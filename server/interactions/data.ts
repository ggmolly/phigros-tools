import { existsSync, readFileSync } from "node:fs";
import { and, desc, eq, inArray, type SQL, sql } from "drizzle-orm";
import { catalogSong, catalogSongs } from "../../src/catalog";
import { parseSimilarity } from "../../src/chartSimilarity";
import type { ReplayHeader } from "../../src/coo";
import { game } from "../../src/game";
import {
  type ChartMetric,
  calculateRanking,
  type SimilarityFn,
  SKILLS,
  type Skill,
  songsOf,
} from "../../src/metrics";
import { LEVELS } from "../../src/modules";
import type { PlayerName, PlayerProfile } from "../../src/plays";
import { BINS, GX, GY } from "../../src/touches";
import { cached } from "../cache";
import { db } from "../db";
import { fanPath } from "../fancharts";
import { chartOf, GAME_DIR, known } from "../game";
import { punished } from "../punishments";
import { REPLAY_DIR } from "../replays";
import { activity, fan_replays } from "../schema";
import { replayTouches, uint16s } from "../touches";

// what the bot's cards read that the site's pages don't

const rowsOf = async <T>(query: SQL) => (await db.execute(query)) as unknown as T[];

// a player's own cards count what they declared too, marked as such. rankings stay verified
export const rankingOfProfile = (profile: PlayerProfile, minAccuracy = 0) =>
  calculateRanking(
    { songs: songsOf(profile.top.filter((play) => play.accuracy >= minAccuracy)) },
    "b30",
  );

export const declaredOf = (profile: PlayerProfile) =>
  new Set(
    profile.top
      .filter((play) => play.status === "declared")
      .map((play) => `${play.song}:${play.level}`),
  );

export const notesOf = (chart: Pick<ChartMetric, "songId" | "levelIndex">) =>
  game().chartStats?.[chart.songId]?.[chart.levelIndex]?.notes;

export interface Peer {
  total: number;
  above: number;
  band: number;
  bandAbove: number;
  bandAccuracy: number | null;
}

// how each chart's best compares with everyone's, and with players within 0.05 of the player's RKS (their
// average leaves the player out)
export const peers = cached(
  async (key: string, rks: number, charts: { song: string; level: string }[]) => {
    if (!charts.length) return new Map<string, Peer>();
    const [lo, hi] = [rks - 0.05, rks + 0.05];
    const wanted = sql.join(
      charts.map(({ song, level }) => sql`(${song}, ${level})`),
      sql`, `,
    );
    const rows = await rowsOf<Peer & { song: string; level: string }>(sql`
      select b.song, b.level, count(*)::int total,
        (count(*) filter (where b.score > m.score))::int above,
        (count(*) filter (where p.rks between ${lo} and ${hi}))::int band,
        (count(*) filter (where p.rks between ${lo} and ${hi} and b.score > m.score))::int "bandAbove",
        (avg(b.accuracy) filter (where p.rks between ${lo} and ${hi} and b.key <> m.key))::float8 "bandAccuracy"
      from bests m
      join bests b on b.scope = 0 and b.song = m.song and b.level = m.level
      join players p on p.key = b.key and not p.unlisted and (not ${punished(sql`p.key`)} or p.key = m.key)
      where m.key = ${Buffer.from(key, "hex")} and m.scope = 0 and (m.song, m.level) in (${wanted})
      group by b.song, b.level`);
    return new Map(rows.map((row) => [`${row.song}:${row.level}`, row]));
  },
);

export interface LevelStats {
  level: string;
  players: number;
  accuracy: number | null;
  fc: number;
  phi: number;
}

export const songStats = cached(async (song: string) =>
  rowsOf<LevelStats>(sql`
    select b.level, count(*)::int players, avg(b.accuracy)::float8 accuracy,
      (count(*) filter (where b.fc))::int fc, (count(*) filter (where b.accuracy >= 100))::int phi
    from bests b join players p on p.key = b.key and not p.unlisted and not ${punished(sql`p.key`)}
    where b.scope = 0 and b.song = ${song}
    group by b.level`),
);

// how charts are built alike (scripts/build-chart-similarity.ts), undefined without the file
export const similarity = cached(
  async (): Promise<SimilarityFn | undefined> => {
    try {
      return parseSimilarity(readFileSync(`${GAME_DIR}/chart-similarity.bin`));
    } catch {
      return undefined;
    }
  },
  { always: true, ttl: 0 },
);

export interface NewBest {
  song: string;
  level: string;
  score: number;
  rank: number;
  at: number;
  accuracy: number | null;
  was: number | null;
  wasAccuracy: number | null;
}

export const newBests = (key: Uint8Array): Promise<NewBest[]> =>
  db
    .select({
      song: activity.song,
      level: activity.level,
      score: activity.score,
      rank: activity.rank,
      at: activity.at,
      accuracy: activity.accuracy,
      was: activity.was,
      wasAccuracy: activity.was_accuracy,
    })
    .from(activity)
    .where(and(eq(activity.key, key), known(activity.song)))
    .orderBy(desc(activity.at))
    .limit(50);

// how much each ranked chart leans on each skill, 0 to 1: its percentile among every chart, past the median
export const skillWeights = cached(
  async () => {
    const features: [string, Record<Skill, number>][] = [];
    for (const song of catalogSongs) {
      if (song.unranked) continue;
      song.constants.forEach((constant, index) => {
        const s = game().chartStats?.[song.id]?.[index];
        if (constant == null || !s?.notes || !s.lengthSec) return;
        features.push([
          `${song.id}:${LEVELS[index]}`,
          {
            taps: s.tap / s.notes,
            holds: s.holdSec / s.lengthSec,
            flicks: s.flick / s.notes,
            drags: s.drag / s.notes,
            chords: s.chordCount / s.notes,
            speed: s.peakNps,
            stamina: s.avgNps,
            reading: (s.motionEvents + s.speedChanges) / s.lengthSec,
          },
        ]);
      });
    }
    const weights = new Map<string, Record<Skill, number>>(
      features.map(([key]) => [key, {} as Record<Skill, number>]),
    );
    for (const skill of SKILLS) {
      const sorted = features.map(([, f]) => f[skill]).sort((a, b) => a - b);
      for (const [key, f] of features) {
        const percentile = sorted.indexOf(f[skill]) / Math.max(1, sorted.length - 1);
        weights.get(key)![skill] = Math.max(0, 2 * percentile - 1);
      }
    }
    return weights;
  },
  { always: true, ttl: 0 },
);

export interface Touches {
  grid: Uint32Array;
  bins: Uint32Array;
  count: number;
  timing: number | null;
}

const summed = (rows: { touches: Uint8Array; offsets: Uint8Array }[]) => {
  const grid = new Uint32Array(GX * GY);
  const bins = new Uint32Array(BINS);
  for (const row of rows) {
    uint16s(row.touches).forEach((n, i) => {
      grid[i]! += n;
    });
    uint16s(row.offsets).forEach((n, i) => {
      bins[i]! += n;
    });
  }
  return { grid, bins };
};

// a replay's, computed on the spot while the worker hasn't backfilled it
export async function touchesOf(sha256: string): Promise<Touches | undefined> {
  const [row] = await rowsOf<{
    touches: Uint8Array | null;
    offsets: Uint8Array | null;
    timing: number | null;
    song: string | null;
    level: string | null;
    header: ReplayHeader;
    fan: boolean;
  }>(sql`
    select touches, offsets, timing, song, level, header, false fan from replays where sha256 = ${sha256}
    union all
    select touches, offsets, timing, null, null, header, true from fan_replays where sha256 = ${sha256}`);
  if (!row) return undefined;
  if (row.touches && row.offsets)
    return {
      ...summed([{ touches: row.touches, offsets: row.offsets }]),
      count: 1,
      timing: row.timing,
    };
  const file = `${REPLAY_DIR}/${sha256}.pigeon`;
  if (!existsSync(file)) return undefined;
  const chart = row.fan
    ? fanPath(row.header.hash)
    : `${GAME_DIR}/chart-data/${row.song}/${chartOf(row.song!, row.level!, row.header)}.phc`;
  const { touches, offsets } = replayTouches(readFileSync(file), chart);
  return {
    grid: Uint32Array.from(touches),
    bins: Uint32Array.from(offsets),
    count: 1,
    timing: row.timing,
  };
}

// the player's newest 2000 verified replays, summed
export async function touchesBy(key: Uint8Array): Promise<Touches | undefined> {
  const rows = await rowsOf<{
    touches: Uint8Array;
    offsets: Uint8Array;
    timing: number | null;
  }>(sql`
    select touches, offsets, timing from (
      select touches, offsets, timing, created from replays
        where key = ${key} and status = 'verified' and touches is not null
      union all
      select touches, offsets, timing, created from fan_replays
        where key = ${key} and status = 'verified' and touches is not null
    ) t order by created desc limit 2000`);
  if (!rows.length) return undefined;
  const timed = rows.filter((row) => row.timing !== null);
  return {
    ...summed(rows),
    count: rows.length,
    timing: timed.length ? timed.reduce((sum, row) => sum + row.timing!, 0) / timed.length : null,
  };
}

export interface Ranked {
  rank: number;
  player: PlayerName;
  rks: number;
  points: number;
}

// the linked players who used the bot in a server within 90 days
export async function serverRanking(
  guild: string,
  by: "rks" | "points",
  limit: number,
  offset: number,
) {
  const order = by === "rks" ? sql`p.rks desc, p.rks_at, p.key` : sql`p.points desc, p.key`;
  const rows = await rowsOf<
    PlayerName & { rank: number; rks: number; points: number; total: number }
  >(sql`
    select p.id, p.name, p.number, p.avatar, p.rks, p.points,
      (row_number() over (order by ${order}))::int rank, (count(*) over ())::int total
    from discord_guilds g
    join discord_users u on u.id = g.discord
    join players p on p.key = u.player and not p.unlisted and not ${punished(sql`p.key`)}
    where g.guild = ${guild} and g.seen > ${Date.now() - 90 * 86_400_000} and ${by === "rks" ? sql`p.rks` : sql`p.points`} > 0
    order by rank limit ${limit} offset ${offset}`);
  return {
    count: rows[0]?.total ?? 0,
    players: rows.map(({ id, name, number, avatar, rks, points, rank }) => ({
      rank,
      player: { id, name, number, avatar },
      rks,
      points,
    })) satisfies Ranked[],
  };
}

export const songTitle = (song: string) => catalogSong(song)?.title ?? song;

// the file each fan replay was played on, whose picture the site keeps (/fan/<file>/cover.jpg)
export async function fanFiles(replays: string[]) {
  if (!replays.length) return new Map<string, string>();
  const rows = await db
    .select({ sha256: fan_replays.sha256, file: fan_replays.hash })
    .from(fan_replays)
    .where(inArray(fan_replays.sha256, replays));
  return new Map(rows.map((row) => [row.sha256, row.file]));
}
