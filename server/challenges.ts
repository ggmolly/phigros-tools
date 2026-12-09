import { and, desc, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { gameSongId } from "../src/catalog";
import type { ReplayHeader } from "../src/pigeon";
import type { PlayerName } from "../src/plays";
import { DAY } from "./cache";
import { db } from "./db";
import { fanTitle } from "./fancharts";
import { NAME, nameIn } from "./players";
import { challenges, fan_charts, fan_replays as fans, players, replays } from "./schema";

// how challenges work: see the wiki's Friends.md
// one is on a replay of a chart of the game (`replay`) or of a fan chart (`fan`), which has no modifiers

const DAYS = 7 * DAY;

const open = () => and(isNull(challenges.result), gt(challenges.expires, Date.now()));
const from = alias(players, "from");
const on = (replay: string) => or(eq(challenges.replay, replay), eq(challenges.fan, replay));

// what a challenge says of its replay, whichever table it's in. a fan chart's `song` is the game's id of it,
// and it has a `file` (its sha512) and a title
const verified = sql<boolean>`coalesce(${replays.status}, ${fans.status}) = 'verified'`;
const REPLAY = {
  song: sql<string>`coalesce(${replays.song}, ${fans.header}->>'id')`,
  level: sql<string>`coalesce(${replays.level}, ${fans.header}->>'difficulty')`,
  mods: sql<number>`coalesce(${replays.mods}, 0)`.mapWith(Number),
  score: sql<number>`coalesce(${replays.score}, ${fans.score})`.mapWith(Number),
  replay: sql<string>`coalesce(${challenges.replay}, ${challenges.fan})`,
  file: fans.hash,
  title: fan_charts.title,
};

// the newest verified replay of the result, else a pending one, else an unverified one
export async function replayOf(
  key: Uint8Array,
  m: { song: string; level: string; mods: number; score: number; file?: string },
) {
  const table = m.file ? fans : replays;
  const [row] = await db
    .select({ sha256: table.sha256, status: table.status })
    .from(table)
    .where(
      m.file
        ? and(eq(fans.key, key), eq(fans.hash, m.file), eq(fans.score, m.score))
        : and(
            eq(replays.key, key),
            eq(replays.song, gameSongId(m.song)),
            eq(replays.level, m.level),
            eq(replays.score, m.score),
            eq(replays.mods, m.mods),
          ),
    )
    .orderBy(
      sql`case ${table.status} when 'verified' then 0 when 'pending' then 1 else 2 end`,
      desc(table.created),
    )
    .limit(1);
  return row;
}

export async function keep(fromKey: Uint8Array, to: Uint8Array, replay: string, fan: boolean) {
  const same = and(eq(challenges.from, fromKey), eq(challenges.to, to), on(replay), open());
  if (await db.$count(challenges, same)) return;
  const created = Date.now();
  await db.insert(challenges).values({
    from: fromKey,
    to,
    [fan ? "fan" : "replay"]: replay,
    created,
    expires: created + DAYS,
  });
}

// marks the returned challenges as told
export async function untold(to: Uint8Array) {
  const rows = await db
    .select({
      id: challenges.id,
      player: nameIn(from),
      ...REPLAY,
      seed: sql<number>`(coalesce(${replays.header}, ${fans.header})->>'seed')::bigint`.mapWith(
        Number,
      ),
    })
    .from(challenges)
    .leftJoin(replays, eq(replays.sha256, challenges.replay))
    .leftJoin(fans, eq(fans.sha256, challenges.fan))
    .leftJoin(fan_charts, eq(fan_charts.hash, fans.hash))
    .innerJoin(from, eq(from.key, challenges.from))
    .where(and(eq(challenges.to, to), eq(challenges.told, false), verified, open()));
  if (rows.length)
    await db
      .update(challenges)
      .set({ told: true })
      .where(
        inArray(
          challenges.id,
          rows.map((row) => row.id),
        ),
      );
  // a chart of the game has no file or title to tell
  return rows.map(({ file, title, ...row }) => ({
    ...row,
    ...(file && { file, title: title ?? undefined }),
  }));
}

export const sentWith = (replay: string) =>
  db
    .selectDistinct({ from: challenges.from, to: challenges.to })
    .from(challenges)
    .where(and(on(replay), open()));

export const dropUnverified = (replay: string) =>
  db.delete(challenges).where(on(replay)).returning({ from: challenges.from });

export const dropBetween = (a: Uint8Array, b: Uint8Array) =>
  db
    .delete(challenges)
    .where(
      and(
        isNull(challenges.result),
        or(
          and(eq(challenges.from, a), eq(challenges.to, b)),
          and(eq(challenges.from, b), eq(challenges.to, a)),
        ),
      ),
    );

export const challenging = async (replay: string) => (await db.$count(challenges, on(replay))) > 0;

export interface Settled {
  from: PlayerName;
  to: PlayerName;
  song: string;
  level: string;
  score: number;
  result: number;
  title?: string;
}

type Play = { key: Uint8Array; score: number; header: ReplayHeader };

// only challenges already told and sent before the play, with the same seed
const settles = (play: Play, table: typeof replays | typeof fans) =>
  and(
    eq(challenges.to, play.key),
    eq(challenges.told, true),
    open(),
    lt(challenges.created, play.header.date * 1000),
    sql`(${table.header}->>'seed')::bigint = ${play.header.seed ?? 0}`,
  );

async function told(
  play: Play,
  settled: { from: Uint8Array; score: number }[],
  chart: Pick<Settled, "song" | "level" | "title">,
): Promise<Settled[]> {
  if (!settled.length) return [];
  const names = await db
    .select({ key: players.key, player: NAME })
    .from(players)
    .where(inArray(players.key, [play.key, ...settled.map((row) => row.from)]));
  const nameOf = (key: Uint8Array) => names.find((row) => Buffer.from(row.key).equals(key))!.player;
  return settled.map((row) => ({
    ...chart,
    from: nameOf(row.from),
    to: nameOf(play.key),
    score: row.score,
    result: play.score,
  }));
}

// a play settles the challenges of the same chart, level and modifiers
export async function settle(sha256: string) {
  const [play] = await db.select().from(replays).where(eq(replays.sha256, sha256));
  if (!play) return [];
  const settled = await db
    .update(challenges)
    .set({ result: play.score })
    .from(replays)
    .where(
      and(
        settles(play, replays),
        eq(replays.sha256, challenges.replay),
        eq(replays.song, play.song),
        eq(replays.level, play.level),
        eq(replays.mods, play.mods),
      ),
    )
    .returning({ from: challenges.from, score: replays.score });
  return told(play, settled, { song: play.song, level: play.level });
}

// a fan chart's play settles the challenges on the same file of it
export async function settleFan(sha256: string) {
  const [play] = await db.select().from(fans).where(eq(fans.sha256, sha256));
  if (!play) return [];
  const settled = await db
    .update(challenges)
    .set({ result: play.score })
    .from(fans)
    .where(and(settles(play, fans), eq(fans.sha256, challenges.fan), eq(fans.hash, play.hash)))
    .returning({ from: challenges.from, score: fans.score });
  const { id: song, difficulty: level } = play.header;
  return told(play, settled, { song, level, title: await fanTitle(play.hash) });
}

// settled challenges also stay until they expire
export const expireChallenges = () =>
  db.delete(challenges).where(lt(challenges.expires, Date.now()));

export async function openChallenges(key: Uint8Array) {
  const to = alias(players, "to");
  const rows = await db
    .select({
      from: nameIn(from),
      to: nameIn(to),
      sent: sql<boolean>`${challenges.from} = ${key}`.mapWith(Boolean),
      ...REPLAY,
      verified: verified.mapWith(Boolean),
      expires: challenges.expires,
    })
    .from(challenges)
    .leftJoin(replays, eq(replays.sha256, challenges.replay))
    .leftJoin(fans, eq(fans.sha256, challenges.fan))
    .leftJoin(fan_charts, eq(fan_charts.hash, fans.hash))
    .innerJoin(from, eq(from.key, challenges.from))
    .innerJoin(to, eq(to.key, challenges.to))
    .where(and(or(eq(challenges.from, key), eq(challenges.to, key)), open()))
    .orderBy(desc(challenges.created));
  // a received challenge shows once its replay is verified, as in the game
  return rows
    .filter((row) => row.sent || row.verified)
    .map(({ from: sender, to: receiver, sent, ...row }) => ({
      ...row,
      sent,
      player: sent ? receiver : sender,
    }));
}
