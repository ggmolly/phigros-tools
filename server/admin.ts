import { readdir, rm, stat, statfs } from "node:fs/promises";
import { basename } from "node:path";
import {
  and,
  count,
  countDistinct,
  desc,
  eq,
  gte,
  inArray,
  like,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { getCookie, type H3Event, HTTPError } from "nitro/h3";
import * as v from "valibot";
import type { Role } from "../src/roles";
import { cached, DAY } from "./cache";
import { db, slow } from "./db";
import * as editor from "./editor";
import { KEPT } from "./events";
import * as friends from "./friends";
import * as live from "./live";
import { build, log, logged } from "./log";
import { github, MODS_DIR } from "./mods";
import { fold, mayHold, rolesOf } from "./players";
import {
  CATALOG_QUEUE,
  DEAD_QUEUE,
  deadLetters,
  openQueue,
  queueCatalog,
  queueVerify,
  VERIFY_QUEUE,
} from "./queue";
import { infoOf, REPLAY_DIR } from "./replays";
import * as rooms from "./rooms";
import {
  devices,
  error_marks,
  event_days,
  events,
  labels,
  matches,
  players,
  replays,
  saves,
} from "./schema";
import { SESSION, sessionClaim, sessionPlayer } from "./session";

/*
 * What /admin shows (src/routes/admin.tsx): the pages seen, who plays and what, what the server is doing and holds
 * now, the players and replays an admin looks up, and the logs VictoriaLogs keeps (routes/api/admin). Only the players
 * data/config.toml names as admins get any of it, anyone else a 404 as if there were nothing here.
 */

/** Whether the signed-in player has the role. */
export async function holds(event: H3Event, role: Role = "admin") {
  const cookie = getCookie(event, SESSION);
  const id = sessionClaim(cookie)?.id;
  if (!id || !mayHold(id, role)) return undefined;
  const who = await sessionPlayer(cookie);
  return who && rolesOf(who.key).includes(role) ? who : undefined;
}

/** The signed-in player when they have the role, a 404 otherwise. */
export async function allowed(event: H3Event, role: Role = "admin") {
  const who = await holds(event, role);
  if (!who) throw HTTPError.status(404);
  return who;
}

const day = (ago: number) => new Date(Date.now() - ago * DAY).toISOString().slice(0, 10);
const human = eq(events.is_bot, false);
const seen = { views: count(), visitors: countDistinct(events.visitor_hash) };
// the rows of a query written as sql, where counts read better than through drizzle's builder
const rows = async <T>(query: SQL) => [...(await slow.execute(query))] as T[];
// the utc day of a column holding a time in ms
const dayOf = (column: string) =>
  sql.raw(`to_char(to_timestamp(${column} / 1000.0) at time zone 'utc', 'YYYY-MM-DD')`);

/** A row for each of the last days, `zero` for those a query found nothing on. */
function daily<T extends { day: string }>(days: number, found: T[], zero: Omit<T, "day">) {
  const known = new Map(found.map((row) => [row.day, row]));
  return Array.from({ length: days }, (_, at) => {
    const name = day(days - 1 - at);
    return known.get(name) ?? ({ day: name, ...zero } as T);
  });
}

type Step = { name: string; at: string; parts?: Record<string, string> };
// the steps toward playing Phigros++ and toward bringing a save over: a visitor is at a step when they saw an
// address it matches and were at the steps before, and its parts tell the answers given there apart
const WAYS: Record<"phigrospp" | "save", Step[]> = {
  phigrospp: [
    { name: "Saw the home page", at: "^/$" },
    { name: "Opened Get Phigros++", at: "^/phigrospp" },
    {
      name: "Said their device",
      at: "^/phigrospp\\?device=",
      parts: { Android: "^/phigrospp\\?device=android", iOS: "^/phigrospp\\?device=ios" },
    },
  ],
  save: [
    { name: "Opened Bring Your Save Over", at: "^/start" },
    {
      name: "Said where their save is",
      at: "^/start\\?device=",
      parts: {
        Android: "^/start\\?device=android",
        iOS: "^/start\\?device=ios",
        "No device left": "^/start\\?device=gone",
      },
    },
    {
      name: "Were told what to do",
      at: "^/start\\?device=(ios|gone|android&root)",
      parts: {
        "Android with root": "^/start\\?.*root=true",
        "Android without root": "^/start\\?.*root=false",
        iOS: "^/start\\?device=ios",
        "No device left": "^/start\\?device=gone",
      },
    },
    { name: "Opened Rebuild", at: "^/rebuild" },
  ],
};
const REACHED = [
  ...new Set(
    Object.values(WAYS)
      .flat()
      .flatMap((step) => [step.at, ...Object.values(step.parts ?? {})]),
  ),
];
const INSTALLER = "ggmolly/PhigrosPlusPlus-Installer";

/** How many times the installer was downloaded, all its releases together, as GitHub counts them. */
const downloads = cached(
  async () => {
    const releases: { assets: { download_count: number }[] }[] = JSON.parse(
      await github(`${INSTALLER}/releases?per_page=100`),
    );
    return releases.flatMap(({ assets }) => assets).reduce((sum, a) => sum + a.download_count, 0);
  },
  { ttl: 3_600_000, always: true },
);

// the queries of an answer at once, each named by its part
async function together<T extends Record<string, unknown>>(parts: T) {
  const done = await Promise.all(Object.values(parts));
  return Object.fromEntries(Object.keys(parts).map((name, at) => [name, done[at]])) as {
    [K in keyof T]: Awaited<T[K]>;
  };
}
// an answer of /admin is counted at most once a minute
const minutely = { ttl: 60_000, always: true };

/**
 * The pages seen: each day's totals over twice the days asked, so they compare with the days before, then over the
 * days asked (90 at most, as long as the pages themselves are kept) what was seen most, by whom, from where and when,
 * and how far visitors went on the ways to Phigros++.
 */
export const traffic = cached(async (days: number) => {
  const start = day(Math.min(days, KEPT) - 1);
  const since = gte(events.day, start);
  // the most seen values of a column, among people or among bots
  const top = (column: AnyPgColumn, bots = false) =>
    slow
      .select({ name: sql<string>`coalesce(${column}, '')`, ...seen })
      .from(events)
      .where(sql`${since} and ${events.is_bot} = ${bots}`)
      .groupBy(column)
      .orderBy(desc(count()))
      .limit(20);
  const hour = (part: string) =>
    sql.raw(`extract(${part} from to_timestamp(ts / 1000.0) at time zone 'utc')::int`);
  const found = await together({
    // the days that are over have their totals kept (server/events.ts), today's are counted as they are now
    over: slow
      .select({
        day: event_days.day,
        views: event_days.views,
        visitors: event_days.visitors,
        bot_views: event_days.bot_views,
      })
      .from(event_days)
      .where(gte(event_days.day, day(2 * days - 1))),
    today: slow
      .select({
        visitors: sql<number>`(count(distinct ${events.visitor_hash}) filter (where ${human}))::int`,
        views: sql<number>`(count(*) filter (where ${human}))::int`,
        bot_views: sql<number>`(count(*) filter (where ${events.is_bot}))::int`,
      })
      .from(events)
      .where(eq(events.day, day(0))),
    // how many visitors were at each set of steps, a column for each of REACHED
    reached: rows<Record<string, boolean> & { n: number }>(
      sql`select v.*, count(*)::int n from (select ${sql.join(
        REACHED.map((at, index) => sql`bool_or(path ~ ${at}) ${sql.raw(`r${index}`)}`),
        sql`, `,
      )} from events where day >= ${start}::date and not is_bot group by visitor_hash) v
        group by ${sql.raw(REACHED.map((_, index) => `r${index}`).join(", "))}`,
    ),
    made: slow
      .select({ n: count() })
      .from(players)
      .where(gte(players.created, Date.parse(start))),
    pages: top(events.path),
    referrers: top(events.referrer_domain),
    countries: top(events.country),
    browsers: top(events.browser),
    devices: top(events.device),
    bots: top(events.bot_match, true),
    downloads: downloads().catch(() => null),
    // a visit is a visitor's day: how many pages it saw and the one it began on. entries and how many pages a
    // visit saw (those of 10 and more together) both come from them
    visits: rows<{
      entries: { name: string; visits: number; alone: number }[] | null;
      depth: { pages: number; visits: number }[] | null;
    }>(
      sql`with v as (select count(*) n, (array_agg(path order by ts))[1] entry from events
          where day >= ${start}::date and not is_bot group by visitor_hash)
        select (select json_agg(e) from (select entry name, count(*)::int visits,
            (count(*) filter (where n = 1))::int alone from v group by entry order by visits desc limit 20) e) entries,
          (select json_agg(d) from (select least(n, 10)::int pages, count(*)::int visits
            from v group by 1 order by 1) d) depth`,
    ),
    // where the home page led, an empty name for a visit that ended on it
    after: rows<{ name: string; views: number }>(
      sql`select coalesce(next, '') name, count(*)::int views from (
          select path, lead(path) over (partition by visitor_hash order by ts) next from events
          where day >= ${start}::date and not is_bot
        ) e where path = '/' and next is distinct from '/' group by next order by views desc limit 12`,
    ),
    // the pages seen in each hour of the week, utc: dow 0 is sunday
    hours: rows<{ dow: number; hour: number; views: number }>(
      sql`select ${hour("dow")} as dow, ${hour("hour")} as hour, count(*)::int as views from events
        where day >= ${start}::date and not is_bot group by 1, 2`,
    ),
  });
  const { over, today, reached, made, visits, ...rest } = found;
  // the visitors who were at all of these
  const at = (all: string[]) =>
    reached
      .filter((row) => all.every((step) => row[`r${REACHED.indexOf(step)}`]))
      .reduce((sum, row) => sum + row.n, 0);
  // a step counts who was at it and at every step before, so each narrows the one above
  const way = (steps: Step[]) =>
    steps.map(({ name, parts = {} }, index) => {
      const before = steps.slice(0, index + 1).map((step) => step.at);
      return {
        name,
        value: at(before),
        parts: Object.entries(parts).map(([part, of]) => ({
          name: part,
          value: at([...before, of]),
        })),
      };
    });
  return {
    ...rest,
    days: daily(2 * days, [...over, { day: day(0), ...today[0]! }], {
      views: 0,
      visitors: 0,
      bot_views: 0,
    }),
    ways: {
      phigrospp: [...way(WAYS.phigrospp), { name: "Made a profile", value: made[0]!.n, parts: [] }],
      save: way(WAYS.save),
    },
    entries: visits[0]?.entries ?? [],
    depth: visits[0]?.depth ?? [],
  };
}, minutely);

/**
 * Who registered and who played each day over twice the days asked, what the profiles made in the days asked went
 * on to do, how the players spread by RKS, and the 500 last seen.
 */
export const people = cached(async (days: number) => {
  const from = Date.parse(day(days - 1));
  const twice = Date.parse(day(2 * days - 1));
  const now = Date.now();
  const found = await together({
    totals: rows<Record<string, number>>(
      sql`select count(*)::int registered,
          (count(*) filter (where created < ${twice}))::int before,
          (count(*) filter (where seen >= ${now - DAY}))::int as day,
          (count(*) filter (where seen >= ${now - 7 * DAY}))::int as week,
          (count(*) filter (where seen >= ${now - 30 * DAY}))::int as month,
          (count(*) filter (where unlisted))::int unlisted,
          (select count(*) from devices where removed is null)::int devices,
          (select count(*) from friends a join friends b on a.player = b.friend and a.friend = b.player
            where a.player < a.friend)::int friendships,
          (select count(*) from friends a where not exists (
            select 1 from friends b where b.player = a.friend and b.friend = a.player))::int asked
        from players`,
    ),
    // a profile's days with a play and its last one. kept is counted among the profiles a week old
    after: rows<Record<string, number>>(
      sql`select count(*)::int made,
          (count(*) filter (where exists (select 1 from saves where saves.id = players.id)))::int saved,
          (count(*) filter (where exists (
            select 1 from devices where owner = players.key and removed is null)))::int joined,
          (count(*) filter (where p.days >= 1))::int played,
          (count(*) filter (where p.days >= 2))::int again,
          (count(*) filter (where created <= ${now - 7 * DAY}))::int old,
          (count(*) filter (where created <= ${now - 7 * DAY} and p.last >= created + ${7 * DAY}))::int kept
        from players left join (
          select key, count(distinct played / ${DAY}) days, max(played) last from plays group by key
        ) p using (key) where created >= ${from}`,
    ),
    seen: rows<{ day: string; in_day: number; in_week: number; in_month: number }>(
      sql`select day::text, in_day, in_week, in_month from seen_days
        where day >= ${day(2 * days - 1)}::date order by day`,
    ),
    made: rows<{ day: string; n: number }>(
      sql`select ${dayOf("created")} as day, count(*)::int n from players where created >= ${twice} group by 1`,
    ),
    active: rows<{ day: string; n: number }>(
      sql`select ${dayOf("played")} as day, count(distinct key)::int n from plays
        where played >= ${twice} group by 1`,
    ),
    // how many players have each half of an RKS, and how many of them were seen within a week
    rks: rows<{ rks: number; n: number; recent: number }>(
      sql`select floor(rks * 2)::float / 2 rks, count(*)::int n,
          (count(*) filter (where seen >= ${now - 7 * DAY}))::int recent
        from players where rks > 0 group by 1 order by 1`,
    ),
    // the RKS half, nine tenths and 99 of 100 players are under, and the highest
    marks: rows<{ marks: number[] | null; top: number | null }>(
      sql`select to_json(percentile_cont(array[0.5, 0.9, 0.99]) within group (order by rks)) marks,
          max(rks)::float top from players where rks > 0`,
    ),
    list: rows<{
      id: string;
      name: string;
      number: number;
      rks: number;
      created: number;
      seen: number;
      unlisted: boolean;
      devices: number;
      plays: number;
      replays: number;
    }>(
      sql`select id, name, number, rks, created::float, seen::float, unlisted,
          (select count(*) from devices where owner = players.key and removed is null)::int devices,
          (select count(*) from plays where plays.key = players.key)::int plays,
          (select count(*) from replays where replays.key = players.key)::int replays
        from players order by seen desc limit 500`,
    ),
  });
  return {
    ...found,
    totals: found.totals[0]!,
    after: found.after[0]!,
    marks: found.marks[0]!,
    made: daily(2 * days, found.made, { n: 0 }),
    active: daily(2 * days, found.active, { n: 0 }),
  };
}, minutely);

/** The players as `people` lists them, each with what they show right now: online, the chart they play, their room. */
async function peopleNow(days: number) {
  const found = await people(days);
  const online = friends.shown();
  return {
    ...found,
    list: found.list.map((player) => ({
      ...player,
      online: online.has(player.id),
      playing: online.get(player.id) ?? null,
      room: rooms.roomOf(player.id)?.id ?? null,
    })),
  };
}

/**
 * What was played: each day's songs, replays and matches over twice the days asked, and over the days asked the
 * levels, modifiers, accuracies and charts played and how the replays were judged.
 */
export const played = cached(async (days: number) => {
  const from = Date.parse(day(days - 1));
  const twice = Date.parse(day(2 * days - 1));
  const named = (table: string, column: string, time: string) =>
    rows<{ name: string; n: number }>(
      sql`select ${sql.raw(column)}::text name, count(*)::int n from ${sql.raw(table)}
        where ${sql.raw(time)} >= ${from} group by 1 order by n desc`,
    );
  const found = await together({
    // accuracy is the sum of the day's: the average of several days weighs each by its plays
    days: rows<{
      day: string;
      plays: number;
      players: number;
      hours: number;
      notes: number;
      accuracy: number;
    }>(
      sql`select ${dayOf("played")} as day, count(*)::int plays, count(distinct key)::int players,
          sum(duration)::float / 3600 hours, sum(perfect + good)::float notes, sum(accuracy)::float accuracy
        from plays where played >= ${twice} group by 1`,
    ),
    replays: rows<{ day: string; n: number; verified: number }>(
      sql`select ${dayOf("created")} as day, count(*)::int n,
          (count(*) filter (where status = 'verified'))::int verified
        from replays where created >= ${twice} group by 1`,
    ),
    matches: rows<{ day: string; n: number; seats: number }>(
      sql`select ${dayOf("matches.played")} as day, count(distinct matches.id)::int n, count(key)::int seats
        from matches left join match_plays on match = matches.id where matches.played >= ${twice} group by 1`,
    ),
    levels: named("plays", "level", "played"),
    // by the modifiers' bits (src/modifiers.ts), 0 for a play without any
    mods: named("plays", "mods", "played"),
    statuses: named("replays", "status", "created"),
    games: named("replays", "game", "created"),
    // by whole percent, everything under 90 together
    accuracy: rows<{ accuracy: number; n: number }>(
      sql`select greatest(89, floor(accuracy))::int accuracy, count(*)::int n from plays
        where played >= ${from} group by 1 order by 1`,
    ),
    charts: rows<{ song: string; level: string; plays: number; players: number }>(
      sql`select song, level, count(*)::int plays, count(distinct key)::int players from plays
        where played >= ${from} group by 1, 2 order by plays desc limit 20`,
    ),
  });
  return {
    ...found,
    days: daily(2 * days, found.days, { plays: 0, players: 0, hours: 0, notes: 0, accuracy: 0 }),
    replays: daily(2 * days, found.replays, { n: 0, verified: 0 }),
    matches: daily(2 * days, found.matches, { n: 0, seats: 0 }),
  };
}, minutely);

/** How many files a folder holds, folders inside it too, and their bytes together. */
async function folder(name: string) {
  const entries = (await readdir(name, { recursive: true, withFileTypes: true })).filter((entry) =>
    entry.isFile(),
  );
  const sizes = await Promise.all(
    entries.map(async (entry) => (await stat(`${entry.parentPath}/${entry.name}`)).size),
  );
  return { name, bytes: sizes.reduce((sum, size) => sum + size, 0), files: entries.length };
}

/** What the server keeps and where: each table, the folders of files, the disk they're on, and the queues' waits. */
export function storage() {
  return together({
    tables: rows<{ name: string; bytes: number; rows: number }>(
      sql`select relname name, pg_total_relation_size(oid)::float bytes, greatest(reltuples, 0)::float rows
        from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace order by bytes desc`,
    ),
    folders: Promise.all(["./data/saves", REPLAY_DIR, MODS_DIR].map(folder)),
    disk: statfs("./data").then((disk) => ({
      free: disk.bavail * disk.bsize,
      size: disk.blocks * disk.bsize,
    })),
    queues: openQueue()
      .catch(() => undefined)
      .then(
        (queue) =>
          queue &&
          Promise.all(
            [VERIFY_QUEUE, DEAD_QUEUE, CATALOG_QUEUE].map(async (name) => ({
              name,
              waiting: (await queue.checkQueue(name)).messageCount,
            })),
          ),
      ),
  });
}

// the players a name, a `Name#0042` or an id names
function named(typed: string) {
  const [name = "", number] = typed.trim().split("#");
  return or(
    eq(players.id, name),
    number
      ? and(eq(players.fold, fold(name)), eq(players.number, Number(number)))
      : like(players.fold, `${fold(name)}%`),
  );
}

/** The players a name, a `Name#0042` or an id finds, with what the server holds of each. */
export async function found(typed: string) {
  if (!typed.trim()) return [];
  const matched = await db
    .select()
    .from(players)
    .where(named(typed))
    .orderBy(desc(players.seen))
    .limit(10);
  return Promise.all(
    matched.map(async ({ key, fold: _, avatar, background, intro, ...player }) => {
      const { counts, ...rest } = await together({
        counts: rows<Record<string, number>>(
          sql`select (select count(*) from plays where key = ${key})::int plays,
            (select count(*) from replays where key = ${key} and status = 'verified')::int verified,
            (select count(*) from replays where key = ${key} and status = 'unverified')::int unverified,
            (select count(*) from replays where key = ${key} and status = 'pending')::int pending,
            (select count(*) from friends where player = ${key})::int friends`,
        ).then(([counts]) => counts!),
        save: db
          .select({ updated: saves.updated, size: saves.size })
          .from(saves)
          .where(eq(saves.id, player.id))
          .then(([save]) => save),
        devices: db
          .select({
            name: sql<string>`coalesce(${labels.name}, ${devices.name})`,
            added: devices.added,
            removed: devices.removed,
          })
          .from(devices)
          .leftJoin(labels, eq(labels.key, devices.key))
          .where(eq(devices.owner, key))
          .orderBy(devices.added),
      });
      return {
        ...player,
        key: Buffer.from(key).toString("hex"),
        roles: rolesOf(key),
        counts,
        ...rest,
      };
    }),
  );
}

const REPLAY = {
  sha256: replays.sha256,
  player: players.id,
  name: players.name,
  number: players.number,
  song: replays.song,
  level: replays.level,
  score: replays.score,
  game: replays.game,
  mods: replays.mods,
  status: replays.status,
  result: replays.result,
  timing: replays.timing,
  created: replays.created,
};

/** A replay by its sha256 or its page's address, with how it was judged, null for none. */
export async function replayOf(typed: string) {
  const sha256 = typed.trim().split("/").pop() ?? "";
  const [replay] = await db
    .select(REPLAY)
    .from(replays)
    .innerJoin(players, eq(players.key, replays.key))
    .where(eq(replays.sha256, sha256));
  return replay ?? null;
}

type Asked = Record<string, unknown>;

/** The last 100 replays of a status, a game version and a player, each only when asked. */
export const replaysOf = ({ status, game, player }: Asked) =>
  db
    .select(REPLAY)
    .from(replays)
    .innerJoin(players, eq(players.key, replays.key))
    .where(
      and(
        status ? eq(replays.status, String(status)) : undefined,
        game ? eq(replays.game, Number(game)) : undefined,
        player ? named(String(player)) : undefined,
      ),
    )
    .orderBy(desc(replays.created))
    .limit(100);

/** What the fields of /admin offer to pick from: the players' tags, the last seen first, and the replays' game versions. */
export const offered = cached(
  () =>
    together({
      players: db
        .select({ name: players.name, number: players.number })
        .from(players)
        .orderBy(desc(players.seen))
        .limit(2000),
      games: rows<{ game: number; unverified: number }>(
        sql`select game, (count(*) filter (where status = 'unverified'))::int unverified
          from replays group by 1 order by 1 desc`,
      ),
    }),
  minutely,
);

/** The replays the worker couldn't judge, the last put aside first, each once with why and what it is. */
async function dead() {
  const letters = new Map((await deadLetters()).map(({ letter }) => [letter.sha256, letter]));
  if (!letters.size) return [];
  const found = await db
    .select(REPLAY)
    .from(replays)
    .innerJoin(players, eq(players.key, replays.key))
    .where(inArray(replays.sha256, [...letters.keys()]));
  return found
    .map((replay) => ({ ...replay, ...letters.get(replay.sha256)! }))
    .sort((a, b) => b.at - a.at);
}

// the days a query asks for: the days' totals are kept for good, a year of them is the most drawn
const span = (query: Asked) => Math.min(365, Math.max(1, Math.floor(Number(query.days)) || 30));

/** What /admin asks for by name (routes/api/admin/[what].get.ts), each from the query of its address. */
export const ASKED = {
  state,
  storage,
  offered,
  traffic: (query: Asked) => traffic(span(query)),
  players: (query: Asked) => peopleNow(span(query)),
  game: (query: Asked) => played(span(query)),
  player: (query: Asked) => found(String(query.q ?? "")),
  replay: (query: Asked) => replayOf(String(query.q ?? "")),
  replays: replaysOf,
  marks: () => db.select().from(error_marks),
  dead,
};

const Mark = v.object({
  source: v.string(),
  message: v.string(),
  state: v.picklist(["", "read", "fixed"]),
  version: v.string(),
});

// replays are judged again, as after a fix of the judge: verified ones already count
async function judge(which: SQL | undefined) {
  const again = await db
    .update(replays)
    .set({ status: "pending", result: null })
    .where(and(which, eq(replays.status, "unverified")))
    .returning({ sha256: replays.sha256 });
  if (!again.length) throw HTTPError.status(404);
  const judged = new Set(again.map(({ sha256 }) => sha256));
  infoOf.drop((of) => judged.has(of));
  offered.clear();
  await Promise.all(again.map(({ sha256 }) => queueVerify(sha256)));
}

/** What an admin does from /admin (routes/api/admin/[what].post.ts), each with the text sent and logged with who. */
export const DONE = {
  judge: (sha256: string) => judge(eq(replays.sha256, sha256)),
  // every unverified replay of a game version
  judgeAll: (game: string) => judge(eq(replays.game, Number(game))),
  catalog: () => queueCatalog(),
  // a dead letter, or all of them for an empty text, judged again
  async retryDead(sha256: string) {
    const taken = await deadLetters((letter) => !sha256 || letter.sha256 === sha256);
    const again = new Set(taken.filter(({ take }) => take).map(({ letter }) => letter.sha256));
    await Promise.all([...again].map(queueVerify));
  },
  // a dead letter, or all of them for an empty text, given up on: the replay and its file go too
  async dropDead(sha256: string) {
    const taken = await deadLetters((letter) => !sha256 || letter.sha256 === sha256);
    const dropped = [
      ...new Set(taken.filter(({ take }) => take).map(({ letter }) => letter.sha256)),
    ];
    if (!dropped.length) return;
    // one judged since keeps its file
    const deleted = await db
      .delete(replays)
      .where(and(inArray(replays.sha256, dropped), eq(replays.status, "pending")))
      .returning({ sha256: replays.sha256 });
    await Promise.all(
      deleted.map(({ sha256 }) => rm(`${REPLAY_DIR}/${sha256}.pigeon`, { force: true })),
    );
  },
  // says an error is read or fixed (see error_marks in server/schema.ts), an empty state takes that back
  async mark(text: string, who: { id: string }) {
    const { state, ...of } = v.parse(Mark, JSON.parse(text));
    const mark = { ...of, state, at: Date.now(), by: who.id };
    if (state)
      await db
        .insert(error_marks)
        .values(mark)
        .onConflictDoUpdate({ target: [error_marks.source, error_marks.message], set: mark });
    else
      await db
        .delete(error_marks)
        .where(and(eq(error_marks.source, of.source), eq(error_marks.message, of.message)));
  },
};
export const did = (who: { id: string }, what: string, text: string) =>
  log.info(`admin.${what}`, { player: who.id, text });

/** What the server holds in memory right now, a number each: a line of them every minute is their history. */
export const gauges = () => ({
  rooms: rooms.gauges().rooms,
  seated: rooms.gauges().seated,
  watching: rooms.gauges().watching,
  games: friends.gauges().sockets,
  online: friends.gauges().online,
  editors: editor.gauges().paired,
  topics: live.gauges().topics,
  memory: Math.round(process.memoryUsage.rss() / 1_048_576),
});

/** The bytes the server keeps, a number each: a line of them every hour is their history. */
export async function kept() {
  const { tables, folders, disk } = await storage();
  return {
    database: tables.reduce((sum, table) => sum + table.bytes, 0),
    free: disk.free,
    ...Object.fromEntries(folders.map(({ name, bytes }) => [basename(name), bytes])),
  };
}

/** What the server holds right now, and how much the database does. */
export async function state() {
  const [[registered], [active], [recent], [played], judged, online] = await Promise.all([
    db.select({ n: count() }).from(players),
    db
      .select({ n: count() })
      .from(players)
      .where(gte(players.seen, Date.now() - DAY)),
    db
      .select({ n: count() })
      .from(players)
      .where(gte(players.seen, Date.now() - 7 * DAY)),
    db.select({ n: count() }).from(matches),
    db.select({ status: replays.status, n: count() }).from(replays).groupBy(replays.status),
    db
      .select({ id: players.id, name: players.name, number: players.number })
      .from(players)
      .where(inArray(players.id, [...friends.shown().keys()])),
  ]);
  const shown = friends.shown();
  return {
    build,
    uptime: Math.round(process.uptime()),
    log: logged(),
    gauges: gauges(),
    open: rooms.openRooms(),
    // who shows online, with the chart they play and the room they sit in
    online: online.map((player) => ({
      ...player,
      playing: shown.get(player.id) ?? null,
      room: rooms.roomOf(player.id)?.id ?? null,
    })),
    players: { all: registered!.n, day: active!.n, week: recent!.n },
    matches: played!.n,
    replays: Object.fromEntries(judged.map(({ status, n }) => [status, n])),
  };
}
