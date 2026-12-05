import { and, desc, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { canonicalSongId } from "../src/catalog";
import type { PlayerName } from "../src/plays";
import { db } from "./db";
import { NAME } from "./players";
import { challenges, players, replays } from "./schema";

/*
 * Challenges between friends (server/friends.ts says how the games ask and hear of them). A player sends a friend one
 * of their replays to beat: it's kept until the friend's next verified play of the same chart, level, modifiers and
 * seed settles it (server/worker.ts), or for DAYS. Nothing else of it is kept, and a friendship ending drops it.
 */

export const DAYS = 7 * 86_400_000;

const open = () => and(isNull(challenges.result), gt(challenges.expires, Date.now()));
const from = alias(players, "from");

/**
 * A player's replay of a result their game kept, the challenge's: the newest verified one, else one waiting for its
 * verdict, else an unverified one.
 */
export async function replayOf(
  key: Uint8Array,
  m: { song: string; level: string; mods: number; score: number },
) {
  const [row] = await db
    .select({ sha256: replays.sha256, status: replays.status })
    .from(replays)
    .where(
      and(
        eq(replays.key, key),
        eq(replays.song, canonicalSongId(m.song.replace(/\.0$/, ""))),
        eq(replays.level, m.level),
        eq(replays.score, m.score),
        eq(replays.mods, m.mods),
      ),
    )
    .orderBy(
      sql`case ${replays.status} when 'verified' then 0 when 'pending' then 1 else 2 end`,
      desc(replays.created),
    )
    .limit(1);
  return row;
}

/** Keeps a challenge, unless the same one is still open. */
export async function keep(fromKey: Uint8Array, to: Uint8Array, replay: string) {
  const same = and(
    eq(challenges.from, fromKey),
    eq(challenges.to, to),
    eq(challenges.replay, replay),
    open(),
  );
  if (await db.$count(challenges, same)) return;
  const created = Date.now();
  await db
    .insert(challenges)
    .values({ from: fromKey, to, replay, created, expires: created + DAYS });
}

/** The open challenges to a player not told yet whose replay is verified, as their game hears of them, now told. */
export async function untold(to: Uint8Array) {
  const rows = await db
    .select({
      id: challenges.id,
      player: { id: from.id, name: from.name, number: from.number, avatar: from.avatar },
      song: replays.song,
      level: replays.level,
      mods: replays.mods,
      score: replays.score,
      seed: sql<number>`(${replays.header}->>'seed')::bigint`.mapWith(Number),
      replay: replays.sha256,
    })
    .from(challenges)
    .innerJoin(replays, eq(replays.sha256, challenges.replay))
    .innerJoin(from, eq(from.key, challenges.from))
    .where(
      and(
        eq(challenges.to, to),
        eq(challenges.told, false),
        eq(replays.status, "verified"),
        open(),
      ),
    );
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
  return rows;
}

/** Who was sent a challenge of this replay: the players whose game may hear of it now that it's verified. */
export const sentWith = (replay: string) =>
  db
    .selectDistinct({ key: challenges.to })
    .from(challenges)
    .where(and(eq(challenges.replay, replay), open()));

/** A replay found unverified can't be a challenge: its challenges go, the players who sent them back. */
export const dropUnverified = (replay: string) =>
  db.delete(challenges).where(eq(challenges.replay, replay)).returning({ from: challenges.from });

/** A friendship ended: the challenges still open between the two go. */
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

/** Whether a replay is the challenge of someone: the worker then tells the server its verdict. */
export const challenging = async (replay: string) =>
  (await db.$count(challenges, eq(challenges.replay, replay))) > 0;

/** A challenge settled by a verified play, as the worker tells the server (CHALLENGES in server/queue.ts). */
export interface Settled {
  from: PlayerName;
  to: PlayerName;
  song: string;
  level: string;
  /** The challenge's score, and the one of the play settling it. */
  score: number;
  result: number;
}

/**
 * A verified replay settles the open challenges told to its player whose replay was of the same chart, level,
 * modifiers and seed, sent before it was played. What it settled.
 */
export async function settle(sha256: string): Promise<Settled[]> {
  const [play] = await db.select().from(replays).where(eq(replays.sha256, sha256));
  if (!play) return [];
  const settled = await db
    .update(challenges)
    .set({ result: play.score })
    .from(replays)
    .where(
      and(
        eq(challenges.to, play.key),
        eq(challenges.told, true),
        open(),
        lt(challenges.created, play.header.date * 1000),
        eq(replays.sha256, challenges.replay),
        eq(replays.song, play.song),
        eq(replays.level, play.level),
        eq(replays.mods, play.mods),
        sql`(${replays.header}->>'seed')::bigint = ${play.header.seed ?? 0}`,
      ),
    )
    .returning({ from: challenges.from, score: replays.score });
  if (!settled.length) return [];
  const names = await db
    .select({ key: players.key, player: NAME })
    .from(players)
    .where(inArray(players.key, [play.key, ...settled.map((row) => row.from)]));
  const nameOf = (key: Uint8Array) => names.find((row) => Buffer.from(row.key).equals(key))!.player;
  return settled.map((row) => ({
    from: nameOf(row.from),
    to: nameOf(play.key),
    song: play.song,
    level: play.level,
    score: row.score,
    result: play.score,
  }));
}

/** Settled or expired challenges are kept until their expiry only. */
export const expireChallenges = () =>
  db.delete(challenges).where(lt(challenges.expires, Date.now()));

/** A player's open challenges, sent and received, newest first, for the site's Friends tab. */
export async function openChallenges(key: Uint8Array) {
  const to = alias(players, "to");
  const rows = await db
    .select({
      from: { id: from.id, name: from.name, number: from.number, avatar: from.avatar },
      to: { id: to.id, name: to.name, number: to.number, avatar: to.avatar },
      sent: sql<boolean>`${challenges.from} = ${key}`.mapWith(Boolean),
      song: replays.song,
      level: replays.level,
      mods: replays.mods,
      score: replays.score,
      verified: sql<boolean>`${replays.status} = 'verified'`.mapWith(Boolean),
      replay: replays.sha256,
      expires: challenges.expires,
    })
    .from(challenges)
    .innerJoin(replays, eq(replays.sha256, challenges.replay))
    .innerJoin(from, eq(from.key, challenges.from))
    .innerJoin(to, eq(to.key, challenges.to))
    .where(and(or(eq(challenges.from, key), eq(challenges.to, key)), open()))
    .orderBy(desc(challenges.created));
  // a challenge received shows once its replay is verified, as the game hears of it
  return rows
    .filter((row) => row.sent || row.verified)
    .map(({ from: sender, to: receiver, sent, ...row }) => ({
      ...row,
      sent,
      player: sent ? receiver : sender,
    }));
}
