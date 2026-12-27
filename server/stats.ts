import { readdir, stat, statfs } from "node:fs/promises";
import { basename } from "node:path";
import {
  count,
  countDistinct,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  type SQL,
  sql,
} from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { PunishmentKind } from "../src/punishments";
import type { Role } from "../src/roles";
import { cached, DAY } from "./cache";
import { db, slow } from "./db";
import * as editor from "./editor";
import { KEPT } from "./events";
import { MODS_DIR } from "./files";
import * as friends from "./friends";
import * as live from "./live";
import { build, logged } from "./log";
import { github } from "./mods";
import { NAME } from "./players";
import { punished, punishedAs } from "./punishments";
import { CATALOG_QUEUE, DEAD_QUEUE, openQueue, VERIFY_QUEUE } from "./queue";
import { REPLAY_DIR } from "./replays";
import * as rooms from "./rooms";
import {
  discord_guilds,
  discord_users,
  event_days,
  events,
  matches,
  players,
  replays,
} from "./schema";

const day = (ago: number) => new Date(Date.now() - ago * DAY).toISOString().slice(0, 10);
const human = eq(events.is_bot, false);
const seen = { views: count(), visitors: countDistinct(events.visitor_hash) };
// raw sql for queries where counts read better than through drizzle's builder
export const rows = async <T>(query: SQL) => [...(await slow.execute(query))] as T[];
const dayOf = (column: string) =>
  sql.raw(`to_char(to_timestamp(${column} / 1000.0) at time zone 'utc', 'YYYY-MM-DD')`);

function daily<T extends { day: string }>(days: number, found: T[], zero: Omit<T, "day">) {
  const known = new Map(found.map((row) => [row.day, row]));
  return Array.from({ length: days }, (_, at) => {
    const name = day(days - 1 - at);
    return known.get(name) ?? ({ day: name, ...zero } as T);
  });
}

type Step = { name: string; at: string; parts?: Record<string, string> };
// a visitor is at a step when they saw a path it matches and were at every step before
// `parts` split a step by the answer given there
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
    { name: "Opened the Save step", at: "^/phigrospp\\?.*step=save" },
    {
      name: "Said where their save is",
      at: "^/phigrospp\\?.*from=",
      parts: {
        Android: "^/phigrospp\\?.*from=android",
        iOS: "^/phigrospp\\?.*from=ios",
        "No device left": "^/phigrospp\\?.*from=gone",
      },
    },
    {
      name: "Were told what to do",
      at: "^/phigrospp\\?.*from=(ios|gone|android&root)",
      parts: {
        "Android with root": "^/phigrospp\\?.*root=true",
        "Android without root": "^/phigrospp\\?.*root=false",
        iOS: "^/phigrospp\\?.*from=ios",
        "No device left": "^/phigrospp\\?.*from=gone",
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

const downloads = cached(
  async () => {
    const releases: { assets: { download_count: number }[] }[] = JSON.parse(
      await github(`${INSTALLER}/releases?per_page=100`),
    );
    return releases.flatMap(({ assets }) => assets).reduce((sum, a) => sum + a.download_count, 0);
  },
  { ttl: 3_600_000, always: true },
);

export async function together<T extends Record<string, unknown>>(parts: T) {
  const done = await Promise.all(Object.values(parts));
  return Object.fromEntries(Object.keys(parts).map((name, at) => [name, done[at]])) as {
    [K in keyof T]: Awaited<T[K]>;
  };
}
export const minutely = { ttl: 60_000, always: true };

// daily totals cover twice the days asked to compare with the period before
export const traffic = cached(async (days: number) => {
  const start = day(Math.min(days, KEPT) - 1);
  const since = gte(events.day, start);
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
    // past days read their kept totals (server/events.ts), today is counted live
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
    // one boolean column per pattern of `REACHED`, then visitors counted per combination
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
    // a visit is one visitor's day, depth puts 10 pages and more together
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
    // where the home page led, an empty name when the visit ended there
    after: rows<{ name: string; views: number }>(
      sql`select coalesce(next, '') name, count(*)::int views from (
          select path, lead(path) over (partition by visitor_hash order by ts) next from events
          where day >= ${start}::date and not is_bot
        ) e where path = '/' and next is distinct from '/' group by next order by views desc limit 12`,
    ),
    // utc, dow 0 is sunday
    hours: rows<{ dow: number; hour: number; views: number }>(
      sql`select ${hour("dow")} as dow, ${hour("hour")} as hour, count(*)::int as views from events
        where day >= ${start}::date and not is_bot group by 1, 2`,
    ),
  });
  const { over, today, reached, made, visits, ...rest } = found;
  const at = (all: string[]) =>
    reached
      .filter((row) => all.every((step) => row[`r${REACHED.indexOf(step)}`]))
      .reduce((sum, row) => sum + row.n, 0);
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

const people = cached(async (days: number) => {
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
          (count(*) filter (where unlisted and not ${punished(sql`players.key`)}))::int unlisted,
          (count(*) filter (where ${punishedAs(sql`players.key`)} = 'shadow'))::int shadowed,
          (count(*) filter (where ${punishedAs(sql`players.key`)} = 'ban'))::int banned,
          (select count(*) from devices where removed is null)::int devices,
          (select count(*) from friends a join friends b on a.player = b.friend and a.friend = b.player
            where a.player < a.friend)::int friendships,
          (select count(*) from friends a where not exists (
            select 1 from friends b where b.player = a.friend and b.friend = a.player))::int asked
        from players`,
    ),
    // `kept` counts profiles at least a week old that still played a week after being made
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
    // by steps of 0.5 RKS
    rks: rows<{ rks: number; n: number; recent: number }>(
      sql`select floor(rks * 2)::float / 2 rks, count(*)::int n,
          (count(*) filter (where seen >= ${now - 7 * DAY}))::int recent
        from players where rks > 0 group by 1 order by 1`,
    ),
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
      roles: Role[];
      unlisted: boolean;
      punished: PunishmentKind | null;
      devices: number;
      plays: number;
      replays: number;
    }>(
      sql`select id, name, number, rks, created::float, seen::float, to_json(roles) roles, unlisted, ${punishedAs(sql`players.key`)} punished,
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

const whereIs = (id: string, online: ReturnType<typeof friends.shown>) => ({
  playing: online.get(id) ?? null,
  room: rooms.roomOf(id)?.id ?? null,
});

export async function peopleNow(days: number) {
  const found = await people(days);
  const online = friends.shown();
  return {
    ...found,
    list: found.list.map((player) => ({
      ...player,
      online: online.has(player.id),
      ...whereIs(player.id, online),
    })),
  };
}

export const played = cached(async (days: number) => {
  const from = Date.parse(day(days - 1));
  const twice = Date.parse(day(2 * days - 1));
  const named = (table: string, column: string, time: string) =>
    rows<{ name: string; n: number }>(
      sql`select ${sql.raw(column)}::text name, count(*)::int n from ${sql.raw(table)}
        where ${sql.raw(time)} >= ${from} group by 1 order by n desc`,
    );
  const found = await together({
    // a sum, so an average over several days weighs each day by its plays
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
    mods: named("plays", "mods", "played"),
    statuses: named("replays", "status", "created"),
    games: named("replays", "game", "created"),
    // everything under 90% goes together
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

async function folder(name: string) {
  const entries = (await readdir(name, { recursive: true, withFileTypes: true })).filter((entry) =>
    entry.isFile(),
  );
  const sizes = await Promise.all(
    entries.map(async (entry) => (await stat(`${entry.parentPath}/${entry.name}`)).size),
  );
  return { name, bytes: sizes.reduce((sum, size) => sum + size, 0), files: entries.length };
}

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

// logged every minute, these lines are their history
export const gauges = () => {
  const room = rooms.gauges();
  const friend = friends.gauges();
  return {
    rooms: room.rooms,
    seated: room.seated,
    watching: room.watching,
    games: friend.sockets,
    online: friend.online,
    editors: editor.gauges().paired,
    topics: live.gauges().topics,
    memory: Math.round(process.memoryUsage.rss() / 1_048_576),
  };
};

// logged every hour, these lines are their history
export async function kept() {
  const { tables, folders, disk } = await storage();
  return {
    database: tables.reduce((sum, table) => sum + table.bytes, 0),
    free: disk.free,
    ...Object.fromEntries(folders.map(({ name, bytes }) => [basename(name), bytes])),
  };
}

export async function state() {
  const shown = friends.shown();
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
      .select(NAME)
      .from(players)
      .where(inArray(players.id, [...shown.keys()])),
  ]);
  return {
    build,
    uptime: Math.round(process.uptime()),
    log: logged(),
    gauges: gauges(),
    open: rooms.openRooms(),
    online: online.map((player) => ({
      ...player,
      ...whereIs(player.id, shown),
    })),
    players: { all: registered!.n, day: active!.n, week: recent!.n },
    matches: played!.n,
    replays: Object.fromEntries(judged.map(({ status, n }) => [status, n])),
  };
}

// daily rows cover twice the days asked, to compare with the period before
export const botStats = cached(async (days: number) => {
  const from = day(days - 1);
  const named = (column: string) =>
    rows<{ name: string; n: number }>(
      sql`select ${sql.raw(column)}::text name, count(*)::int n from discord_uses
        where day >= ${from}::date group by 1 order by n desc`,
    );
  const found = await together({
    days: rows<{ day: string; uses: number; users: number; servers: number; failed: number }>(
      sql`select to_char(day, 'YYYY-MM-DD') as day, count(*)::int uses, count(distinct "user")::int users,
          count(distinct server)::int servers, (count(*) filter (where outcome = 'failed'))::int failed
        from discord_uses where day >= ${day(2 * days - 1)}::date group by 1`,
    ),
    // the time a card takes is the time to draw it, a text answers at once
    commands: rows<{
      name: string;
      uses: number;
      users: number;
      failed: number;
      refused: number;
      took: number | null;
    }>(
      sql`select command name, count(*)::int uses, count(distinct "user")::int users,
          (count(*) filter (where outcome = 'failed'))::int failed,
          (count(*) filter (where outcome not in ('card', 'text', 'failed')))::int refused,
          (percentile_cont(0.5) within group (order by took) filter (where outcome = 'card'))::int took
        from discord_uses where day >= ${from}::date group by 1 order by uses desc`,
    ),
    outcomes: named("outcome"),
    places: named("place"),
    installs: named("install"),
    linked: named("linked"),
    profiles: slow
      .select({ n: count() })
      .from(discord_users)
      .where(isNotNull(discord_users.player)),
    servers: slow
      .select({ n: countDistinct(discord_guilds.guild) })
      .from(discord_guilds)
      .where(sql`${discord_guilds.seen} >= ${Date.now() - KEPT * DAY}`),
  });
  return {
    ...found,
    days: daily(2 * days, found.days, { uses: 0, users: 0, servers: 0, failed: 0 }),
    profiles: found.profiles[0]!.n,
    servers: found.servers[0]!.n,
  };
}, minutely);
