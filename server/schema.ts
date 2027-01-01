import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  unique,
} from "drizzle-orm/pg-core";
import type { ReplayHeader } from "../src/coo";
import type { DiscordSettings } from "../src/discord";
import type { FanSite } from "../src/fancharts";
import type { DiscordKind, PunishmentKind } from "../src/punishments";
import type { Kind, Stage } from "../src/roadmap";
import type { Role } from "../src/roles";
import type {
  Decision,
  MatchResult,
  MatchState,
  MatchWhy,
  RoundSettings,
  Seeding,
  TournamentState,
} from "../src/tournaments";

// `bun run generate` writes changes to drizzle/, applied when the server and worker start (server/db.ts)

// an ed25519 public key (32 bytes), read back as a Buffer
const bytes = customType<{ data: Uint8Array; driverData: Buffer }>({ dataType: () => "bytea" });
// drizzle's own jsonb stringifies the value, then bun encodes it a second time
const json = <T>() => customType<{ data: T }>({ dataType: () => "jsonb" })();
const ms = () => bigint({ mode: "number" });
const owner = () =>
  bytes()
    .notNull()
    .references(() => players.key);

// `number` is unique per `fold`, the name with case and unicode variants folded
// `rks_at` is when RKS last changed, so the first player to reach it ranks first
// `hide_favourites` keeps their favorites off their page and the bot
export const players = pgTable(
  "players",
  {
    key: bytes().primaryKey(),
    id: text().notNull().unique(),
    name: text().notNull(),
    fold: text().notNull(),
    number: integer().notNull(),
    intro: text().notNull().default(""),
    avatar: text().notNull().default(""),
    background: text().notNull().default(""),
    roles: text().array().$type<Role[]>().notNull().default([]),
    unlisted: boolean().notNull().default(false),
    hide_favourites: boolean().notNull().default(false),
    rks: doublePrecision().notNull().default(0),
    rks_at: ms().notNull().default(0),
    points: doublePrecision().notNull().default(0),
    created: ms().notNull(),
    seen: ms().notNull().default(0),
  },
  (t) => [
    unique().on(t.fold, t.number),
    index().on(t.rks.desc(), t.rks_at),
    index().on(t.points.desc()),
    index().on(t.seen),
  ],
);

// the time of each key's last signed request, which only goes forward against replays (server/auth.ts)
export const keys = pgTable("keys", { key: bytes().primaryKey(), last_time: ms().notNull() });

// a joined device signs with its own key, acting as `owner` (the key whose recovery phrase made the profile)
// a removed device stays, refused
export const devices = pgTable(
  "devices",
  {
    key: bytes().primaryKey(),
    owner: owner(),
    name: text().notNull(),
    added: ms().notNull(),
    removed: ms(),
  },
  (t) => [index().on(t.owner)],
);

// a punishment runs from `created` to `expires` unless `lifted` first. both kinds leave every ranking: a ban shows
// (the player's page, /punishments, their game) and closes rooms and friends, a shadow ban tells no one
// `no_sync` refuses what their game syncs, `devices` refuses other profiles from the devices they were seen on
// `told` is when their game showed the notice, `by` the admin (none for shadow bans older than this table)
export const punishments = pgTable(
  "punishments",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    player: owner(),
    kind: text().$type<PunishmentKind>().notNull(),
    message: text().notNull().default(""),
    no_sync: boolean().notNull().default(false),
    devices: boolean().notNull().default(false),
    by: bytes().references(() => players.key),
    created: ms().notNull(),
    expires: ms().notNull(),
    told: ms(),
    lifted: ms(),
  },
  (t) => [index().on(t.player), index().on(t.created.desc())],
);

// what the Discord server's admins gave through the bot (bot/moderation.ts), apart from any profile. `discord` is the
// user's id with `name` their username then, `by` the admin's. a warning ends as it's created
export const discord_punishments = pgTable(
  "discord_punishments",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    discord: text().notNull(),
    name: text().notNull(),
    kind: text().$type<DiscordKind>().notNull(),
    message: text().notNull(),
    by: text().notNull(),
    created: ms().notNull(),
    expires: ms().notNull(),
    lifted: ms(),
  },
  (t) => [index().on(t.discord), index().on(t.created.desc())],
);

// the devices a profile's game ran on. `id` is a keyed hash of what the game says its device is, never the id itself
// `tool` is the last tool the game saw reading or changing it from inside (phigrospp.tool), and when
export const hardware = pgTable(
  "hardware",
  { id: text().notNull(), player: owner(), seen: ms().notNull(), tool: text(), tooled: ms() },
  (t) => [primaryKey({ columns: [t.id, t.player] }), index().on(t.player)],
);

// a code shown on a signed-in device lets another join with its own key, only public keys reach the server
// a code works once for 10 minutes, one per profile at a time
export const invites = pgTable("invites", {
  code: text().primaryKey(),
  owner: owner().unique(),
  expires: ms().notNull(),
});

export const labels = pgTable("labels", {
  key: bytes()
    .primaryKey()
    .references(() => devices.key),
  name: text().notNull(),
});

// the file itself is in data/saves (server/saves.ts), `summary` is a base64 CloudSaveSummary
// offers are saves sent from the site that the game offers to load once
const slot = (name: string) =>
  pgTable(name, {
    id: text()
      .primaryKey()
      .references(() => players.id),
    updated: ms().notNull(),
    size: integer().notNull(),
    summary: text(),
  });
export const saves = slot("saves");
export const offers = slot("offers");

const record = {
  key: owner(),
  song: text().notNull(),
  level: text().notNull(),
  score: integer().notNull(),
  accuracy: doublePrecision().notNull(),
  fc: boolean().notNull(),
};

// unproven records sent by the game, shown as imported
export const imported = pgTable("imported", { ...record, updated: ms().notNull() }, (t) => [
  primaryKey({ columns: [t.key, t.song, t.level] }),
]);

// typed on the site to rebuild a save (see declareRecords), shown above the chart's best
// but counted nowhere until a play from the game reaches it
export const declared = pgTable("declared", record, (t) => [
  primaryKey({ columns: [t.key, t.song, t.level] }),
]);

// where a verified replay's fingers first touched (32×18 cells) and how early or late its notes were hit (4 ms bins),
// as Uint16Arrays, and each note's offset as an Int16Array, which tells a copy (server/touches.ts)
const touched = { touches: bytes(), offsets: bytes(), hits: bytes() };
// a verified replay played before the rules changed, judged again with the new ones: its header holds that result
const outdated = boolean().notNull().default(false);

// what judging a replay found (server/worker.ts): both results, which rule it broke when they're the same, and the
// song time of each pause with how long it stayed paused in all, in seconds
export interface Judgement {
  recorded: object;
  replayed: object;
  broken?: string;
  pauses?: number[];
  paused?: number;
}

// `play` is the sha256 without the signature: anyone can sign a play, so it counts for whoever sent it first
// `result` holds both results when the re-simulation finds it unverified
export const replays = pgTable(
  "replays",
  {
    sha256: text().primaryKey(),
    play: text().unique(),
    key: owner(),
    song: text().notNull(),
    level: text().notNull(),
    score: integer().notNull(),
    game: integer().notNull(),
    header: json<ReplayHeader>().notNull(),
    status: text().notNull().default("pending"),
    result: json<Judgement>(),
    created: ms().notNull(),
    timing: doublePrecision(),
    mods: integer().notNull().default(0),
    outdated,
    ...touched,
  },
  (t) => [
    index().on(t.key, t.song, t.level, t.score, t.mods),
    index().on(t.created).where(sql`${t.status} = 'pending'`),
  ],
);

// read in ranking order from the index: ties go to the earliest replay, then the earliest record (`created`)
// `scope` 0 counts verified replays and imported records, 1 verified replays only
export const bests = pgTable(
  "bests",
  {
    ...record,
    scope: integer().notNull(),
    played: ms(),
    created: ms().notNull(),
    sha256: text().references(() => replays.sha256),
  },
  (t) => [
    primaryKey({ columns: [t.key, t.song, t.level, t.scope] }),
    index().on(t.scope, t.song, t.level, t.score.desc(), t.played, t.created),
  ],
);

// apart from `bests` since modded plays are no game records, verified replays only
// `score` is the total after modifiers, which the board ranks by. `factor` is what the mods make of the chart's
// worth in points (coo's difficulty.factor), null until the worker read it
export const modded = pgTable(
  "modded",
  {
    ...record,
    mods: integer().notNull(),
    factor: doublePrecision(),
    played: ms().notNull(),
    created: ms().notNull(),
    sha256: text()
      .notNull()
      .references(() => replays.sha256),
  },
  (t) => [
    primaryKey({ columns: [t.key, t.song, t.level, t.mods] }),
    index().on(t.song, t.level, t.score.desc(), t.played, t.created),
  ],
);

// a fan chart (PhiZone, Phira) a replay named: its text and links to its site, its files are in data/fancharts
// (server/fancharts.ts). `hash` is the sha512 of its file as published, `board` a fingerprint of its played
// notes: files sharing one share a leaderboard. `fold` is what a search looks in
export const fan_charts = pgTable(
  "fan_charts",
  {
    hash: text().primaryKey(),
    board: text().notNull(),
    site: text().$type<FanSite>().notNull(),
    chart: text().notNull(),
    title: text().notNull(),
    composer: text().notNull(),
    charter: text().notNull(),
    level: text().notNull(),
    difficulty: doublePrecision().notNull(),
    worth: doublePrecision(),
    cover: text().notNull(),
    fold: text().notNull(),
    hidden: boolean().notNull().default(false),
    created: ms().notNull(),
  },
  (t) => [index().on(t.board, t.created)],
);

// the columns a fan chart is shown with
export const fanText = {
  board: fan_charts.board,
  site: fan_charts.site,
  chart: fan_charts.chart,
  title: fan_charts.title,
  composer: fan_charts.composer,
  charter: fan_charts.charter,
  level: fan_charts.level,
  difficulty: fan_charts.difficulty,
  worth: fan_charts.worth,
  cover: fan_charts.cover,
};

// replays of fan charts, apart from `replays` so they count for no RKS and rank on their own leaderboards
// `result` holds both results of an unverified one, or why its chart couldn't be had
export const fan_replays = pgTable(
  "fan_replays",
  {
    sha256: text().primaryKey(),
    play: text().unique(),
    key: owner(),
    hash: text().notNull(),
    score: integer().notNull(),
    header: json<ReplayHeader>().notNull(),
    status: text().notNull().default("pending"),
    result: json<Judgement | { reason: string }>(),
    created: ms().notNull(),
    timing: doublePrecision(),
    outdated,
    ...touched,
  },
  (t) => [
    index().on(t.created).where(sql`${t.status} = 'pending'`),
    index().on(t.key, t.created.desc()),
  ],
);

// each player's best verified replay on a fan chart's board, read in ranking order like `bests`
export const fan_bests = pgTable(
  "fan_bests",
  {
    key: owner(),
    board: text().notNull(),
    score: integer().notNull(),
    accuracy: doublePrecision().notNull(),
    fc: boolean().notNull(),
    played: ms().notNull(),
    created: ms().notNull(),
    sha256: text()
      .notNull()
      .references(() => fan_replays.sha256),
  },
  (t) => [
    primaryKey({ columns: [t.key, t.board] }),
    index().on(t.board, t.score.desc(), t.played, t.created),
  ],
);

// each player's best verified replay on a fan chart's board with each set of modifiers, as `modded` is to `bests`:
// `score` is the total after modifiers, `factor` what they make of the chart's worth, null until the worker read it
export const fan_modded = pgTable(
  "fan_modded",
  {
    key: owner(),
    board: text().notNull(),
    mods: integer().notNull(),
    factor: doublePrecision(),
    score: integer().notNull(),
    accuracy: doublePrecision().notNull(),
    fc: boolean().notNull(),
    played: ms().notNull(),
    created: ms().notNull(),
    sha256: text()
      .notNull()
      .references(() => fan_replays.sha256),
  },
  (t) => [
    primaryKey({ columns: [t.key, t.board, t.mods] }),
    index().on(t.board, t.score.desc(), t.played, t.created),
  ],
);

const result = {
  score: integer().notNull(),
  accuracy: doublePrecision().notNull(),
  maxcombo: integer().notNull(),
  perfect: integer().notNull(),
  good: integer().notNull(),
  bad: integer().notNull(),
  miss: integer().notNull(),
};

// plays are summaries the game sends of every song finished, with no replay
// activity is the rank each new best took (`song` is "fan:<board>" for a fan chart's), history the RKS and rank
// once a day
export const plays = pgTable(
  "plays",
  {
    key: owner(),
    song: text().notNull(),
    level: text().notNull(),
    ...result,
    duration: doublePrecision().notNull(),
    played: ms().notNull(),
    mods: integer().notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.key, t.played, t.song, t.level] }),
    // rows arrive in about the order they were played, which a brin index needs
    index().using("brin", t.played),
  ],
);
export const activity = pgTable(
  "activity",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    key: owner(),
    song: text().notNull(),
    level: text().notNull(),
    score: integer().notNull(),
    rank: integer().notNull(),
    at: ms().notNull(),
    // the new best's accuracy and the best it replaced, unknown before they were kept and for fan charts
    accuracy: doublePrecision(),
    was: integer(),
    was_accuracy: doublePrecision(),
  },
  (t) => [index().on(t.key, t.at.desc()), index().on(t.at.desc()).where(sql`${t.rank} = 1`)],
);
export const history = pgTable(
  "history",
  {
    key: owner(),
    day: date().notNull(),
    rks: doublePrecision().notNull(),
    rank: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.key, t.day] })],
);

// only rooms without a password keep their matches
// `place` is the rank order, so tied plays keep the order they finished in
export const matches = pgTable(
  "matches",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    room: text().notNull(),
    name: text().notNull(),
    song: text().notNull(),
    level: text().notNull(),
    mods: integer().notNull(),
    played: ms().notNull(),
  },
  (t) => [index().on(t.room, t.played.desc()), index().on(t.played, t.id)],
);
export const match_plays = pgTable(
  "match_plays",
  {
    match: integer()
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    key: owner(),
    place: integer().notNull(),
    ...result,
    level: text().notNull(),
    mods: integer().notNull(),
    // whether the streamed frames give the told result (server/worker.ts), null until judged
    verified: boolean(),
  },
  (t) => [primaryKey({ columns: [t.match, t.key] })],
);

// a row is a player asking another: they're friends once both asked
export const friends = pgTable(
  "friends",
  { player: owner(), friend: owner(), added: ms().notNull() },
  (t) => [primaryKey({ columns: [t.player, t.friend] }), index().on(t.friend)],
);

// `told` once the replay is verified and the friend's game is open
// `result` is the score of the friend's next verified play of it
export const challenges = pgTable(
  "challenges",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    from: owner(),
    to: owner(),
    // the replay to beat: one of a chart of the game, or `fan`, one of a fan chart
    replay: text().references(() => replays.sha256, { onDelete: "cascade" }),
    fan: text().references(() => fan_replays.sha256, { onDelete: "cascade" }),
    created: ms().notNull(),
    expires: ms().notNull(),
    told: boolean().notNull().default(false),
    result: integer(),
  },
  (t) => [index().on(t.to), index().on(t.from), index().on(t.replay), index().on(t.fan)],
);

// `song` is the site's song id
export const favourites = pgTable(
  "favourites",
  { player: owner(), song: text().notNull(), added: ms().notNull() },
  (t) => [primaryKey({ columns: [t.player, t.song] })],
);

// a thread of the Discord server's suggestions or bug-reports forum (server/roadmap.ts), `id` and `url` are its own
// `path` is each stage it went through with when, `reply` the bot's card under it
export const ideas = pgTable("ideas", {
  id: text().primaryKey(),
  kind: text().$type<Kind>().notNull(),
  title: text().notNull(),
  body: text().notNull(),
  // its poster's Discord id with `name` their username then, or the profile that posted it from the site with
  // `name` its name#number then
  discord: text(),
  player: bytes().references(() => players.key),
  name: text().notNull(),
  url: text().notNull(),
  path: json<[Stage, number][]>().notNull(),
  created: ms().notNull(),
  reply: text(),
});

// a thread's other messages, `id` being the message's: one gone from Discord is gone from here
export const idea_replies = pgTable(
  "idea_replies",
  {
    id: text().primaryKey(),
    idea: text()
      .notNull()
      .references(() => ideas.id, { onDelete: "cascade" }),
    discord: text().notNull(),
    name: text().notNull(),
    body: text().notNull(),
    at: ms().notNull(),
    edited: ms(),
  },
  (t) => [index().on(t.idea, t.at)],
);

export const idea_votes = pgTable(
  "idea_votes",
  {
    idea: text()
      .notNull()
      .references(() => ideas.id, { onDelete: "cascade" }),
    player: owner(),
    at: ms().notNull(),
  },
  (t) => [primaryKey({ columns: [t.idea, t.player] })],
);

// no address is kept, the visitor hash changes daily and only bots keep their user agent
// rows go after 90 days, daily totals stay in event_days (server/worker.ts)
export const events = pgTable(
  "events",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    ts: ms().notNull(),
    day: date().notNull(),
    path: text().notNull(),
    referrer_domain: text(),
    browser: text().notNull(),
    device: text().notNull(),
    is_bot: boolean().notNull().default(false),
    visitor_hash: text().notNull(),
    bot_ua: text(),
    bot_match: text(),
    country: text(),
  },
  (t) => [index().on(t.day), index().on(t.day, t.path), index().on(t.day, t.is_bot)],
);
// an error marked fixed in `version` (a Phigros++ release or site build) comes back when seen after it
export const error_marks = pgTable(
  "error_marks",
  {
    source: text().notNull(),
    message: text().notNull(),
    state: text().notNull(),
    version: text().notNull(),
    at: ms().notNull(),
    by: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.source, t.message] })],
);
// each error is posted to Discord once, and again if it comes back after a fix
export const error_posts = pgTable(
  "error_posts",
  {
    source: text().notNull(),
    message: text().notNull(),
    at: ms().notNull(),
  },
  (t) => [primaryKey({ columns: [t.source, t.message] })],
);
// what lets an admin's agent use /api/mcp (server/tokens.ts): `hash` is the token's sha256, the token isn't kept
export const mcp_tokens = pgTable("mcp_tokens", {
  hash: bytes().primaryKey(),
  owner: owner(),
  name: text().notNull(),
  created: ms().notNull(),
  used: ms().notNull().default(0),
});
// a Discord user of the public bot (server/interactions): the profile they approved on /link, what /settings keeps
export const discord_users = pgTable("discord_users", {
  id: text().primaryKey(),
  player: bytes()
    .references(() => players.key)
    .unique(),
  name: text().notNull(),
  settings: json<DiscordSettings>().notNull(),
  linked: ms(),
});
// a code /link gave, approved on the site within 10 minutes. `token` edits the command's answer once approved
export const discord_codes = pgTable("discord_codes", {
  code: text().primaryKey(),
  discord: text().notNull().unique(),
  name: text().notNull(),
  avatar: text(),
  token: text().notNull(),
  expires: ms().notNull(),
});
// the servers a linked user used the bot in, for their leaderboard
export const discord_guilds = pgTable(
  "discord_guilds",
  {
    guild: text().notNull(),
    discord: text()
      .notNull()
      .references(() => discord_users.id, { onDelete: "cascade" }),
    seen: ms().notNull(),
  },
  (t) => [primaryKey({ columns: [t.guild, t.discord] })],
);
// a command the public bot answered, kept 90 days as events are. `user` and `server` are hashes that change daily
// `outcome` is card, text, slow, failed, or the key of what the bot said instead (needLink, noPlayer...)
export const discord_uses = pgTable(
  "discord_uses",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    ts: ms().notNull(),
    day: date().notNull(),
    command: text().notNull(),
    user: text().notNull(),
    server: text(),
    place: text().$type<"server" | "dm" | "group">().notNull(),
    install: text().$type<"server" | "user">().notNull(),
    linked: boolean().notNull(),
    outcome: text().notNull(),
    took: integer().notNull(),
  },
  (t) => [index().on(t.day)],
);
// players only keep their last seen time, so these counts can't be rebuilt later
export const seen_days = pgTable("seen_days", {
  day: date().primaryKey(),
  in_day: integer().notNull(),
  in_week: integer().notNull(),
  in_month: integer().notNull(),
});
export const event_days = pgTable("event_days", {
  day: date().primaryKey(),
  views: integer().notNull(),
  visitors: integer().notNull(),
  bot_views: integer().notNull(),
});
// a bracket of 1v1 matches (server/tournaments.ts). `code` is what players join with, `rounds` is by how many players
// a round has, `wait` in minutes. `removed` are the ids of the players removed since `code` was made, who can't join with
// it, `changed` is when it was last saved
export const tournaments = pgTable(
  "tournaments",
  {
    id: text().primaryKey(),
    code: text().notNull().unique(),
    name: text().notNull(),
    host: owner(),
    state: text().$type<TournamentState>().notNull(),
    paused: boolean().notNull().default(false),
    cap: integer().notNull(),
    seeding: text().$type<Seeding>().notNull(),
    wait: integer().notNull(),
    third: boolean().notNull(),
    rounds: json<Record<string, RoundSettings>>().notNull(),
    size: integer().notNull().default(0),
    created: ms().notNull(),
    started: ms(),
    ended: ms(),
    removed: json<string[]>().notNull().default([]),
    changed: ms(),
  },
  (t) => [index().on(t.host)],
);
const tournament = () =>
  text()
    .notNull()
    .references(() => tournaments.id, { onDelete: "cascade" });
const rival = () => bytes().references(() => players.key);
// `pool` is the IN and AT charts the player had unlocked when joining, gone once the tournament ends
export const tournament_players = pgTable(
  "tournament_players",
  {
    tournament: tournament(),
    player: owner(),
    joined: ms().notNull(),
    seed: integer(),
    rks: doublePrecision().notNull(),
    pool: json<string[]>(),
  },
  (t) => [primaryKey({ columns: [t.tournament, t.player] }), index().on(t.player)],
);
export const tournament_staff = pgTable(
  "tournament_staff",
  { tournament: tournament(), player: owner() },
  (t) => [primaryKey({ columns: [t.tournament, t.player] }), index().on(t.player)],
);
export const tournament_matches = pgTable(
  "tournament_matches",
  {
    tournament: tournament(),
    round: integer().notNull(),
    slot: integer().notNull(),
    a: rival(),
    b: rival(),
    state: text().$type<MatchState>().notNull(),
    at: ms(),
    winner: rival(),
    why: text().$type<MatchWhy>(),
    room: text(),
    opened: ms(),
    ended: ms(),
    result: json<MatchResult>(),
  },
  (t) => [
    primaryKey({ columns: [t.tournament, t.round, t.slot] }),
    index().on(t.room),
    index().on(t.a),
    index().on(t.b),
    index().on(t.state),
  ],
);
// what the host and the staff decided of a match, or who they removed (round 0)
export const tournament_decisions = pgTable(
  "tournament_decisions",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    tournament: tournament(),
    round: integer().notNull(),
    slot: integer().notNull(),
    by: owner(),
    at: ms().notNull(),
    what: text().$type<Decision["what"]>().notNull(),
    player: rival(),
  },
  (t) => [index().on(t.tournament)],
);
// the runs of chartreux's training script (server/chartreux.ts). `at` is when their log last grew, `steps` how many
// they're trained for
export const chartreux_runs = pgTable("chartreux_runs", {
  name: text().primaryKey(),
  at: ms().notNull(),
  steps: integer().notNull(),
  size: text(),
});
// what a run measured at a step, a row for each part of its log: "loss" holds the "val" and "train" of "loss/val"
// and "loss/train"
export const chartreux_rows = pgTable(
  "chartreux_rows",
  {
    run: text()
      .notNull()
      .references(() => chartreux_runs.name, { onDelete: "cascade" }),
    part: text().notNull(),
    step: integer().notNull(),
    numbers: json<Record<string, number>>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.run, t.part, t.step] })],
);
