import { desc, eq, inArray, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { totalOf } from "../src/modifiers";
import type { Page } from "../src/plays";
import type { Match, PlayedRoom, Standing } from "../src/rooms";
import { topics } from "../src/topics";
import { db } from "./db";
import { NAME } from "./players";
import { announce } from "./queue";
import { proven } from "./replays";
import * as t from "./schema";

const PAGE_MATCHES = 100;
const PAGE_ROOMS = 10;

export async function keepMatch(
  room: { id: string; name: string },
  match: Match,
  plays: Omit<typeof t.match_plays.$inferInsert, "match">[],
) {
  const { song, level, mods, date: played } = match;
  match.id = await db.transaction(async (tx) => {
    const [{ id }] = await tx
      .insert(t.matches)
      .values({ room: room.id, name: room.name, song, level, mods, played })
      .returning({ id: t.matches.id });
    await tx.insert(t.match_plays).values(plays.map((play) => ({ ...play, match: id })));
    return id;
  });
  await announce(topics.room(room.id));
}

export async function matchesOf(id: string) {
  const matches: Match[] = [];
  const standings = new Map<string, Standing>();
  const latest = db
    .select({ id: t.matches.id })
    .from(t.matches)
    .where(eq(t.matches.room, id))
    .orderBy(desc(t.matches.played), desc(t.matches.id))
    .limit(PAGE_MATCHES);
  const { key, level, score, mods } = t.match_plays;
  const proof = proven({ key, song: t.matches.song, level, score, mods });
  const rows = await db
    .select({
      of: t.matches,
      play: t.match_plays,
      who: NAME,
      replay: sql<string | null>`(${proof})`,
    })
    .from(t.matches)
    .innerJoin(t.match_plays, eq(t.match_plays.match, t.matches.id))
    .innerJoin(t.players, eq(t.players.key, t.match_plays.key))
    .where(inArray(t.matches.id, latest))
    .orderBy(desc(t.matches.played), desc(t.matches.id), t.match_plays.place);
  for (const { of, play, who, replay } of rows) {
    let match = matches.at(-1);
    if (match?.id !== of.id) {
      match = {
        id: of.id,
        song: of.song,
        level: of.level,
        mods: of.mods,
        date: of.played,
        plays: [],
      };
      matches.push(match);
    }
    const { score, accuracy, maxcombo, perfect, good, bad, miss, level, mods, verified } = play;
    const total = totalOf(score, mods);
    const rank = match.plays.length + 1;
    match.plays.push({
      player: who,
      rank,
      total,
      level,
      mods,
      score,
      accuracy,
      maxcombo,
      perfect,
      good,
      bad,
      miss,
      verified,
      replay,
    });
    const standing = standings.get(who.id) ?? { player: who, wins: 0, matches: 0, total: 0 };
    standing.wins += rank === 1 ? 1 : 0;
    standing.matches += 1;
    standing.total += total;
    standings.set(who.id, standing);
  }
  return {
    name: rows[0]?.of.name,
    matches,
    standings: [...standings.values()].sort((a, b) => b.wins - a.wins || b.total - a.total),
  };
}

export async function playedRooms(offset: number): Promise<Page<PlayedRoom>> {
  const { matches } = t;
  const later = alias(matches, "later");
  // a room's last match is the one with no later match in the same room
  const lasts = await db
    .select({ room: matches.room, name: matches.name, played: matches.played })
    .from(matches)
    .where(
      notExists(
        db
          .select({ id: later.id })
          .from(later)
          .where(
            sql`${later.room} = ${matches.room} and (${later.played}, ${later.id}) > (${matches.played}, ${matches.id})`,
          ),
      ),
    )
    .orderBy(desc(matches.played), desc(matches.id))
    .limit(PAGE_ROOMS + 1)
    .offset(offset);
  const shown = lasts.slice(0, PAGE_ROOMS);
  const ids = shown.map((last) => last.room);
  if (!ids.length) return { items: [], more: false };
  const [played, players] = await Promise.all([
    db
      .select({
        room: matches.room,
        matches: sql<number>`count(*)::int`,
        songs: sql<string[]>`array_agg(${matches.song} order by ${matches.played} desc)`,
      })
      .from(matches)
      .where(inArray(matches.room, ids))
      .groupBy(matches.room),
    db
      .selectDistinct({ room: matches.room, who: NAME })
      .from(matches)
      .innerJoin(t.match_plays, eq(t.match_plays.match, matches.id))
      .innerJoin(t.players, eq(t.players.key, t.match_plays.key))
      .where(inArray(matches.room, ids)),
  ]);
  const items = shown.map(({ room, name, played: last }) => {
    const of = played.find((each) => each.room === room)!;
    return {
      id: room,
      name,
      last,
      matches: of.matches,
      songs: [...new Set(of.songs)],
      players: players.filter((each) => each.room === room).map((each) => each.who),
    };
  });
  return { items, more: lasts.length > PAGE_ROOMS };
}
