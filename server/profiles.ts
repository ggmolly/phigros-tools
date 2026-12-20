import { and, count, desc, eq, gt, like, lt, or, sql } from "drizzle-orm";
import { HTTPError } from "nitro/h3";
import { catalogSong, constantOf, gameSongId, isLevel } from "../src/catalog";
import { totalOf, validMods } from "../src/coo";
import { chartRks } from "../src/metrics";
import { decodeSummary } from "../src/modules";
import {
  type Activity,
  type First,
  LIST_FIRST,
  type Page,
  type PlayedChart,
  type PlayerProfile,
  type PlayStatus,
  statusOf,
} from "../src/plays";
import { cached, DAY, today, whenChanged } from "./cache";
import { db, type Tx, taking } from "./db";
import { FAN, fanRecent, fanShown } from "./fancharts";
import { favourites } from "./favourites";
import { known } from "./game";
import { keyOf, NAME, rolesOf } from "./players";
import { paid } from "./points";
import { banOf, punished } from "./punishments";
import { listed, placeOf, proven } from "./replays";
import { savedSummary } from "./saves";
import * as t from "./schema";
import { addTotals } from "./tell";

// what a player's page shows besides their bests (the plays, activity and history tables in server/schema.ts)
const MAX_PLAYS = 500;
const MAX_COUNT = 1_000_000; // a note count or a score, far past any chart's
const FIRSTS = 5;
const { activity, bests, declared, history, players, plays, replays } = t;

// one JSON play per line. Legacy levels and unknown modifiers are skipped, not refused, because the game
// drops a whole batch that's refused
export async function addPlays(key: Uint8Array, text: string): Promise<number> {
  const lines = text.split("\n").filter(Boolean);
  if (lines.length > MAX_PLAYS) throw HTTPError.status(413, "Too many plays");
  const sent = lines.flatMap((line) => {
    const p = JSON.parse(line) as Record<string, unknown>;
    const n = (field: string, max = Number.MAX_SAFE_INTEGER) => {
      const value = Number(p[field]);
      if (!Number.isFinite(value) || value < 0 || value > max)
        throw HTTPError.status(400, `Bad ${field}: ${line}`);
      return value;
    };
    const whole = (field: string) => Math.round(n(field, MAX_COUNT));
    const level = String(p.level);
    const mods = Number(p.mods ?? 0);
    if (!isLevel(level) || !validMods(mods, 0)) return [];
    return {
      key,
      mods,
      // PostgreSQL keeps no NUL in a text
      song: gameSongId(String(p.song).replaceAll("\0", "")),
      level,
      score: whole("score"),
      accuracy: Math.min(100, n("accuracy")),
      maxcombo: whole("maxcombo"),
      perfect: whole("perfect"),
      good: whole("good"),
      bad: whole("bad"),
      miss: whole("miss"),
      duration: n("duration"),
      played: Math.round(n("date", 1e11) * 1000),
    };
  });
  if (!sent.length) return 0;
  // only the plays that are new count in the totals the Discord bot shows
  const added = await db
    .insert(plays)
    .values(sent)
    .onConflictDoNothing()
    .returning({ perfect: plays.perfect, good: plays.good, duration: plays.duration });
  if (added.length)
    void addTotals({
      notes: added.reduce((sum, play) => sum + play.perfect + play.good, 0),
      seconds: added.reduce((sum, play) => sum + play.duration, 0),
    });
  return sent.length;
}

export async function addAchievement(
  tx: Tx,
  key: Uint8Array,
  song: string,
  level: string,
  score: number,
  timing: number | null,
  accuracy: number,
  was?: { score: number; accuracy: number },
) {
  const rank = await placeOf(tx, song, level, score, timing);
  await tx.insert(activity).values({
    key,
    song,
    level,
    score,
    rank,
    at: Date.now(),
    accuracy,
    was: was?.score,
    was_accuracy: was?.accuracy,
  });
}

// the last call of a day wins
export async function snapshotHistory() {
  await db
    .insert(history)
    .select(
      db
        .select({
          key: players.key,
          day: sql<string>`${today()}::date`.as("day"),
          rks: players.rks,
          // the listed players before them: a punished one gets the place they'd have and takes none
          rank: sql<number>`(1 + coalesce(sum((not ${punished(players.key)})::int) over (
            order by ${players.rks} desc, ${players.rks_at} rows between unbounded preceding and 1 preceding), 0))::int`.as(
            "rank",
          ),
        })
        .from(players)
        .where(and(gt(players.rks, 0), eq(players.unlisted, false))),
    )
    .onConflictDoUpdate({
      target: [history.key, history.day],
      set: taking(history, "rks", "rank"),
    });
}

export async function snapshotSeen() {
  const now = Date.now();
  const within = (days: number) =>
    sql<number>`(count(*) filter (where ${players.seen} >= ${now - days * DAY}))::int`;
  const [seen] = await db
    .select({ in_day: within(1), in_week: within(7), in_month: within(30) })
    .from(players);
  await db
    .insert(t.seen_days)
    .values({ day: today(), ...seen! })
    .onConflictDoUpdate({ target: t.seen_days.day, set: seen! });
}

// one row past the page tells whether there's another
function page<T>(rows: T[], limit: number): Page<T> {
  return { items: rows.slice(0, limit), more: rows.length > limit };
}

async function recentPlays(
  key: Uint8Array,
  offset: number,
  limit: number,
): Promise<Page<PlayedChart>> {
  // the plays the game told of and the verified replays of fan charts are two lists: each is read as far as the
  // page ends, then they're put in one order
  const [rows, fans] = await Promise.all([
    db
      .select({ play: plays, replay: replays.sha256, timing: replays.timing })
      .from(plays)
      .leftJoin(replays, eq(replays.sha256, sql`(${proven(plays)})`))
      .where(and(eq(plays.key, key), known(plays.song)))
      .orderBy(desc(plays.played))
      .limit(offset + limit + 1),
    fanRecent(key, offset + limit + 1),
  ]);
  const played: PlayedChart[] = rows.map(({ play, replay, timing }) => ({
    song: play.song,
    level: play.level,
    score: play.score,
    mods: play.mods,
    total: totalOf(play.score, play.mods),
    accuracy: play.accuracy,
    timing,
    fc: play.bad + play.miss === 0,
    date: play.played,
    replay,
  }));
  return page(
    [...played, ...fans].sort((a, b) => b.date! - a.date!).slice(offset, offset + limit + 1),
    limit,
  );
}

async function activities(key: Uint8Array, offset: number, limit: number): Promise<Page<Activity>> {
  const rows = await db
    .select()
    .from(activity)
    .where(and(eq(activity.key, key), or(known(activity.song), like(activity.song, `${FAN}%`))))
    .orderBy(desc(activity.at), desc(activity.id))
    .limit(limit + 1)
    .offset(offset);
  const boardOf = (song: string) => (song.startsWith(FAN) ? song.slice(FAN.length) : undefined);
  const fans = await fanShown(rows.flatMap(({ song }) => boardOf(song) ?? []));
  return page(
    rows.flatMap(({ song, level, score, rank, at }) => {
      const board = boardOf(song);
      const fan = board ? fans.get(board) : undefined;
      if (board && !fan) return [];
      return { song: fan ? `${fan.site}-${fan.chart}` : song, level, score, rank, date: at, fan };
    }),
    limit,
  );
}

const LISTS = { recent: recentPlays, activity: activities };

export async function profileList(id: string, list: string, offset: number, limit: number) {
  const key = await keyOf(id);
  const read = LISTS[list as keyof typeof LISTS];
  return key && read ? read(key, offset, limit) : undefined;
}

const BEST = 27;
const PHI = 3;

export async function profilePage(id: string): Promise<PlayerProfile | undefined> {
  const found = await pageOf(id);
  if (!found) return undefined;
  const { row, profile } = found;
  const ban = await banOf(id);
  const [rank, pointsRank] = ban
    ? [null, null]
    : await Promise.all([rankOf(id, "rks"), rankOf(id, "points")]);
  // the worker keeps a day hourly (snapshotHistory), today's point follows the RKS shown above it
  const days = [...profile.history];
  const day = today();
  if (rank !== null && row.rks > 0) {
    if (days.at(-1)?.day === day) days.pop();
    days.push({ day, rks: row.rks, rank });
  }
  return { ...profile, rank, pointsRank, history: days, punishment: ban ?? null };
}

// the place among listed players by RKS or points, the earliest to reach it first, as ranked() numbers them
async function placeAmong(row: typeof players.$inferSelect, by: "rks" | "points") {
  if (row.unlisted || row[by] <= 0) return null;
  const [{ above }] = await db
    .select({ above: count() })
    .from(players)
    .where(
      and(
        listed,
        or(
          gt(players[by], row[by]),
          and(
            eq(players[by], row[by]),
            or(
              lt(players.rks_at, row.rks_at),
              and(eq(players.rks_at, row.rks_at), lt(players.key, row.key)),
            ),
          ),
        ),
      ),
    );
  return above + 1;
}

const rankOf = cached(async (id: string, by: "rks" | "points") => {
  const row = (await pageOf(id))?.row;
  return row ? placeAmong(row, by) : null;
});

// a player's points and their rank by them, as their game shows them (server/friends.ts)
export async function standing(key: Uint8Array) {
  const [row] = await db.select().from(players).where(eq(players.key, key));
  return { points: Math.round(row!.points), rank: await placeAmong(row!, "points") };
}

// everything a player's page shows but their rank, which moves with everyone else's
const pageOf = cached(async (id: string) => {
  const [row] = await db.select().from(players).where(eq(players.id, id));
  if (!row) return undefined;
  const [played, typed, days, [totals], recent, activity, summary, pays, starred] =
    await Promise.all([
      db
        .select({
          best: bests,
          status: replays.status,
          outdated: replays.outdated,
          timing: replays.timing,
        })
        .from(bests)
        .leftJoin(replays, eq(replays.sha256, bests.sha256))
        .where(and(eq(bests.key, row.key), eq(bests.scope, 0), known(bests.song)))
        .orderBy(bests.song, bests.level),
      db
        .select()
        .from(declared)
        .where(and(eq(declared.key, row.key), known(declared.song)))
        .orderBy(declared.song, declared.level),
      db
        .select({ day: history.day, rks: history.rks, rank: history.rank })
        .from(history)
        .where(eq(history.key, row.key))
        .orderBy(desc(history.day))
        .limit(365),
      db
        .select({
          plays: count(),
          notes: sql<number>`coalesce(sum(${plays.perfect} + ${plays.good} + ${plays.bad}), 0)::float8`,
          accuracy: sql<number | null>`avg(${plays.accuracy})`,
          maxcombo: sql<number>`coalesce(max(${plays.maxcombo}), 0)`,
        })
        .from(plays)
        .where(eq(plays.key, row.key)),
      recentPlays(row.key, 0, LIST_FIRST),
      activities(row.key, 0, LIST_FIRST),
      savedSummary(id),
      paid(db, row.key),
      row.hide_favourites ? null : favourites(row.key),
    ]);
  const top = [
    ...played.map(({ best, status, outdated, timing }) => ({
      ...best,
      status: statusOf(status, outdated),
      timing,
    })),
    ...typed.map((best) => ({
      ...best,
      played: null,
      sha256: null,
      status: "declared",
      timing: null,
    })),
  ]
    .map((best) => {
      const song = catalogSong(best.song)!;
      const constant = song.unranked ? null : constantOf(song, best.level);
      return {
        song: best.song,
        level: best.level,
        score: best.score,
        mods: 0,
        total: best.score,
        accuracy: best.accuracy,
        timing: best.timing,
        fc: best.fc,
        date: best.played,
        replay: best.sha256,
        status: best.status as PlayStatus,
        rks: constant == null ? 0 : chartRks(best.accuracy, constant),
        counted: false,
      };
    })
    .sort((a, b) => b.rks - a.rks);
  // declared records are listed with the bests and count for nothing
  const counting = top.filter((best) => best.status !== "declared");
  // counted like the game's RKS: the 27 best charts, and the 3 best of those with 100% accuracy
  const ranked = counting.filter((best) => !catalogSong(best.song)!.unranked);
  for (const best of ranked.slice(0, BEST)) best.counted = true;
  for (const best of ranked.filter((b) => b.accuracy >= 100).slice(0, PHI)) best.counted = true;
  // the game's own summary of the uploaded save
  const saved = summary && decodeSummary(summary);
  const profile: Omit<PlayerProfile, "rank" | "pointsRank" | "punishment"> = {
    player: { id: row.id, name: row.name, number: row.number, avatar: row.avatar },
    roles: rolesOf(row.key),
    intro: row.intro,
    background: gameSongId(row.background),
    rks: row.rks,
    points: row.points,
    unlisted: row.unlisted,
    joined: row.created,
    seen: Math.max(row.seen, row.created),
    stats: {
      ...totals!,
      cleared: counting.length,
      fc: counting.filter((best) => best.fc).length,
      phi: counting.filter((best) => best.score >= 1_000_000).length,
    },
    progress: saved ? { challenge: saved.challengeModeRank, levels: saved.counts } : null,
    top,
    paid: pays,
    recent,
    activity,
    history: days.reverse(),
    // those of a newer game than the site knows and fan charts aren't shown, as on the chart list
    favourites: starred?.filter((song) => catalogSong(song)) ?? null,
  };
  return { row, profile };
});

whenChanged("player:", (id) => {
  pageOf.drop((of) => of === id);
  rankOf.drop((of) => of === id);
});
whenChanged("ranking", () => rankOf.clear());

// the latest first places of everyone, or of one player
export async function firstsOf(key?: Uint8Array, limit = FIRSTS): Promise<First[]> {
  const replay = db
    .select({ sha256: replays.sha256 })
    .from(replays)
    .where(
      and(
        eq(replays.key, activity.key),
        eq(replays.song, activity.song),
        eq(replays.level, activity.level),
        eq(replays.score, activity.score),
        eq(replays.status, "verified"),
      ),
    )
    .limit(1);
  return db
    .select({
      player: NAME,
      song: activity.song,
      level: activity.level,
      score: activity.score,
      date: activity.at,
      replay: sql<string | null>`(${replay})`,
    })
    .from(activity)
    .innerJoin(players, eq(players.key, activity.key))
    .where(and(eq(activity.rank, 1), listed, known(activity.song), key && eq(activity.key, key)))
    .orderBy(desc(activity.at))
    .limit(limit);
}

export const latestFirsts = cached(() => firstsOf());
whenChanged("chart:", () => latestFirsts.clear());
whenChanged("ranking", () => latestFirsts.clear());
