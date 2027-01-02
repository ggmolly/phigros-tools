import { randomInt } from "node:crypto";
import {
  and,
  desc,
  eq,
  getTableColumns,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { type H3Event, HTTPError } from "nitro/h3";
import * as v from "valibot";
import type { PlayerName } from "../src/plays";
import { topics } from "../src/topics";
import {
  CAP,
  championOf,
  type Decision,
  type MatchResult,
  roundSizes,
  type Seeding,
  type StartedTournament,
  sizeOf,
  type TournamentMatch,
  type TournamentSummary,
  type TournamentView,
  timeOf,
  WAIT,
} from "../src/tournaments";
import { signedJson, signedRival } from "./auth";
import { cached, DAY, whenChanged } from "./cache";
import { db, taking } from "./db";
import { countsIn, pooled, shuffled } from "./duel";
import { keyFor, tellMatch, whenBack } from "./friends";
import { log } from "./log";
import { clean, NAME, playerId } from "./players";
import { announce } from "./queue";
import {
  bracketLive,
  bracketOutcome,
  bracketStaff,
  closeBracketRoom,
  DuelSet,
  decide,
  ID_LETTERS,
  type Outcome,
  openBracketRoom,
  Pool,
  roomOf,
  URLS,
  whenBracket,
} from "./rooms";
import * as t from "./schema";
import { serial } from "./serial";
import { count, limiter, MINUTE, text } from "./socket";

// brackets of 1v1 matches, each played in a room of its own (rooms.ts), requests and rules: see the wiki's
// Tournaments.md. designed by srxomoiden (the brief of github.com/srxomoiden/phigros-tournament-mod)

const NAME_LENGTH = 32;
const SHOWN = 7 * DAY; // how long a tournament that ended stays in the game's list and the site's
const UNSTARTED = 30 * DAY; // how long one that never starts is kept without a change
const LISTED = 10;

const turn = serial();
/** once what's being written is */
export const idle = () => turn(() => undefined);
const limited = limiter({ create: 3, join: 10, change: 60 });

type Row = typeof t.tournaments.$inferSelect;
type Match = Omit<TournamentMatch, "live">;
// a tournament with its players by joining order and its matches by round
interface Loaded {
  row: Row;
  players: (Omit<typeof t.tournament_players.$inferSelect, "pool"> & { id: string })[];
  staff: string[];
  matches: Match[];
}

const refuse = (status: number, code: string) => new HTTPError({ status, body: { code } });
// without digits: an invite link's code would be read as a number
const LETTERS = ID_LETTERS.replace(/\d/g, "");
const code = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join("");

// 128 pools weigh over a megabyte, only what counts their songs reads them
const { pool: _, ...ENTERED } = getTableColumns(t.tournament_players);

async function load(id: string): Promise<Loaded | undefined> {
  const [row] = await db.select().from(t.tournaments).where(eq(t.tournaments.id, id));
  if (!row) return undefined;
  const { tournament_players: players, tournament_staff: staff, tournament_matches: matches } = t;
  const [entered, helping, drawn] = await Promise.all([
    db.select(ENTERED).from(players).where(eq(players.tournament, id)).orderBy(players.joined),
    db.select().from(staff).where(eq(staff.tournament, id)),
    db
      .select()
      .from(matches)
      .where(eq(matches.tournament, id))
      .orderBy(matches.round, matches.slot),
  ]);
  const ids = (key: Uint8Array | null) => key && playerId(key);
  const last = Math.log2(row.size);
  return {
    row,
    players: entered.map((each) => ({ ...each, id: playerId(each.player) })),
    staff: helping.map((each) => playerId(each.player)),
    matches: drawn.map(({ tournament, a, b, winner, ...m }) => ({
      ...m,
      ...(m.round === last && m.slot === 1 && { third: true }),
      a: ids(a),
      b: ids(b),
      winner: ids(winner),
    })),
  };
}

async function save({ row, players, matches }: Loaded) {
  row.changed = Date.now();
  const keys = new Map(players.map((each) => [each.id, each.player]));
  const key = (id: string | null) => (id === null ? null : keys.get(id)!);
  const { id, ...set } = row;
  await db.transaction(async (tx) => {
    await tx.update(t.tournaments).set(set).where(eq(t.tournaments.id, id));
    if (players.length)
      await tx
        .insert(t.tournament_players)
        .values(players.map(({ id: _, ...each }) => each))
        .onConflictDoUpdate({
          target: [t.tournament_players.tournament, t.tournament_players.player],
          set: taking(t.tournament_players, "seed", "rks"),
        });
    if (row.ended)
      await tx
        .update(t.tournament_players)
        .set({ pool: null })
        .where(eq(t.tournament_players.tournament, id));
    await tx.delete(t.tournament_matches).where(eq(t.tournament_matches.tournament, id));
    if (matches.length)
      await tx.insert(t.tournament_matches).values(
        matches.map(({ third, a, b, winner, ...m }) => ({
          ...m,
          tournament: id,
          a: key(a),
          b: key(b),
          winner: key(winner),
        })),
      );
  });
  await announce(topics.tournament(id));
}

// the bracket ----------------------------------------------------------------------------------------------------------

/** the seeds in the order of the bracket's places, so the best ones meet last: 1 4 2 3 */
function order(size: number): number[] {
  if (size === 1) return [1];
  return order(size / 2).flatMap((seed) => [seed, size + 1 - seed]);
}

const BLANK = {
  state: "pending" as const,
  winner: null,
  why: null,
  room: null,
  opened: null,
  ended: null,
  result: null,
};

/** makes the matches again from the seeds */
function build(l: Loaded) {
  const { row, players } = l;
  const rounds = roundSizes(players.length);
  row.size = rounds.at(-1)!;
  const bySeed = new Map(players.map((each) => [each.seed, each.id]));
  const places = order(row.size).map((seed) => bySeed.get(seed) ?? null);
  l.matches = rounds.flatMap((_, at) =>
    Array.from({ length: row.size / 2 ** (at + 1) }, (_, slot) => ({
      ...BLANK,
      at: null,
      round: at + 1,
      slot,
      a: at ? null : places[2 * slot]!,
      b: at ? null : places[2 * slot + 1]!,
    })),
  );
  if (row.third && rounds.length > 1)
    l.matches.push({
      ...BLANK,
      at: null,
      round: rounds.length,
      slot: 1,
      third: true,
      a: null,
      b: null,
    });
}

function seed(l: Loaded, how: Seeding) {
  l.row.seeding = how;
  const sorted =
    how === "random" ? shuffled(l.players) : l.players.toSorted((a, b) => b.rks - a.rks);
  for (const [i, each] of sorted.entries()) each.seed = i + 1;
  build(l);
}

const find = (l: Loaded, round: number, slot: number) =>
  l.matches.find((m) => m.round === round && m.slot === slot);

// where the two players of a match come from, the third place match gets the semifinals' losers
const feeders = (l: Loaded, { round, slot, third }: Match) =>
  round === 1 ? [] : [0, 1].map((i) => find(l, round - 1, third ? i : 2 * slot + i)!);

const nexts = (l: Loaded, m: Match) => l.matches.filter((each) => feeders(l, each).includes(m));

// who runs it, as its rooms know them
const staffOf = ({ row, staff }: Loaded) => [playerId(row.host), ...staff];

function tellStaff(l: Loaded) {
  for (const m of l.matches) if (m.room && m.state !== "done") bracketStaff(m.room, staffOf(l));
}

async function open(l: Loaded, m: Match) {
  const { row } = l;
  const size = sizeOf(row, m);
  const [a, b] = [m.a!, m.b!];
  const { round, slot, third } = m;
  m.room = await openBracketRoom(
    {
      tournament: row.id,
      name: row.name,
      round,
      slot,
      size,
      third,
      players: [a, b],
      wait: row.wait * MINUTE,
      staff: staffOf(l),
    },
    row.rounds[size]!,
  );
  m.state = "open";
  m.opened = Date.now();
}

// open, without its songs drawn yet: its room knows before `state` does
const waiting = (m: Match) => m.state === "open" && bracketLive(m.room!)?.phase === "waiting";

function hold(m: Match) {
  closeBracketRoom(m.room!, "held");
  Object.assign(m, BLANK);
}

const waking = new Map<string, ReturnType<typeof setTimeout>>();

function wake(id: string, ms: number) {
  clearTimeout(waking.get(id));
  const go = async () => {
    waking.delete(id);
    const l = await load(id);
    if (l?.row.state !== "running") return;
    await catchUp(l);
    await advance(l);
  };
  const again = (error: unknown) => {
    log.error("tournament.failed", { tournament: id, error });
    wake(id, MINUTE);
  };
  // setTimeout only takes 24 days: a time further away is looked at again meanwhile
  waking.set(
    id,
    setTimeout(() => turn(go).catch(again), Math.min(ms, DAY)),
  );
}

/** opens the matches whose players are known and whose time came, and passes on those of matches that end by themselves */
async function advance(l: Loaded) {
  const { row } = l;
  const opened: string[] = [];
  const now = Date.now();
  let next = Infinity;
  // by round: a match only waits for those before it
  for (const m of l.matches) {
    const from = feeders(l, m);
    if (m.state !== "pending") continue;
    if (from.length) {
      const passed = from.map((each) => {
        if (!m.third || !each.winner) return m.third ? null : each.winner;
        return each.winner === each.a ? each.b : each.a;
      });
      [m.a, m.b] = passed as [string | null, string | null];
    }
    if (from.some((each) => each.state !== "done")) continue;
    if (m.a && m.b) {
      if (row.paused) continue;
      const time = timeOf(row, m);
      if (time > now) {
        next = Math.min(next, time);
        continue;
      }
      await open(l, m);
      opened.push(m.room!);
    } else {
      const winner = m.a ?? m.b;
      Object.assign(m, {
        state: "done",
        winner,
        why: winner ? "bye" : "absent",
        ended: Date.now(),
      });
    }
  }
  const over = l.matches.every((m) => m.state === "done");
  Object.assign(row, { state: over ? "done" : "running", ended: over ? Date.now() : null });
  await save(l);
  if (next < Infinity) wake(row.id, next - now);
  if (opened.length) await call(inArray(t.tournament_matches.room, opened));
}

// tells the players who aren't in the room of their match, all of them or `only` one
async function call(which: SQL | undefined, only?: string) {
  const { tournaments, tournament_matches: matches } = t;
  const rows = await db
    .select({ name: tournaments.name, room: matches.room, a: matches.a, b: matches.b })
    .from(matches)
    .innerJoin(tournaments, eq(tournaments.id, matches.tournament))
    .where(which);
  const away = rows.flatMap(({ name, room, a, b }) => {
    const live = bracketLive(room!);
    if (!live || bracketOutcome(room!)) return [];
    const left = live.phase === "waiting" ? live.left : undefined;
    return [
      { id: playerId(a!), key: b!, name, room: room!, left },
      { id: playerId(b!), key: a!, name, room: room!, left },
    ].filter(({ id }) => (!only || id === only) && roomOf(id)?.id !== room);
  });
  const names = await named(away.map(({ key }) => key));
  for (const { id, key, name, room, left } of away) {
    tellMatch(id, { name, room, against: names.get(playerId(key))!, left });
  }
}

// a match opened while its player's game was closed, or that they left since
whenBack((id, key) => {
  const { state, a, b } = t.tournament_matches;
  return call(and(inArray(state, ["open", "live"]), or(eq(a, key), eq(b, key))), id);
});

// one just opened told its players already
const remind = () => {
  const { state, opened } = t.tournament_matches;
  call(and(eq(state, "open"), lt(opened, Date.now() - MINUTE / 2))).catch((error) =>
    log.error("tournaments.remind.failed", { error }),
  );
};

const keyIn = (l: Loaded, id: string) => l.players.find((each) => each.id === id)!.player;

async function named(keys: Uint8Array[]) {
  const rows = keys.length
    ? await db.select(NAME).from(t.players).where(inArray(t.players.key, keys))
    : [];
  return new Map<string, PlayerName>(rows.map((row) => [row.id, row]));
}

function resultOf({ duel }: Outcome): MatchResult | null {
  if (!duel.cards.length) return null;
  const rounds = duel.rounds.flatMap(({ entry, tiebreak, plays }) => {
    const { song, level } = duel.cards.find((card) => card.entry === entry)!;
    return Object.keys(plays).length ? [{ song, level, tiebreak, plays }] : [];
  });
  return { totals: duel.totals, rounds };
}

function decided(m: Match, outcome: Outcome) {
  const { winner, why } = outcome;
  Object.assign(m, { state: "done", winner, why, result: resultOf(outcome), ended: Date.now() });
}

// matches whose result couldn't be written as it came, their rooms still hold it
async function catchUp(l: Loaded) {
  let late = false;
  for (const m of l.matches) {
    const outcome = m.room && m.state !== "done" && bracketOutcome(m.room);
    if (!outcome) continue;
    decided(m, outcome);
    late = true;
  }
  if (late) await advance(l);
}

// what a match's room tells. one closed meanwhile isn't its match's any more
function follow(tournament: string, room: string, then: (l: Loaded, m: Match) => Promise<void>) {
  turn(async () => {
    const l = await load(tournament);
    const m = l?.matches.find((each) => each.room === room && each.state !== "done");
    if (l && m) await then(l, m);
  }).catch((error) => {
    log.error("tournament.failed", { tournament, room, error });
    // the room may close meanwhile, and its result with it: only `then` still has it
    setTimeout(() => follow(tournament, room, then), MINUTE);
  });
}

whenBracket({
  drawn: ({ tournament }, room) =>
    follow(tournament, room, async (l, m) => {
      if (m.state === "live") return;
      m.state = "live";
      await save(l);
    }),
  decided: ({ tournament }, room, outcome) =>
    follow(tournament, room, async (l, m) => {
      decided(m, outcome);
      await advance(l);
    }),
});

// the matches after one that would change with it, those that ended without a room (a bye) take theirs along
function after(l: Loaded, m: Match): Match[] {
  return nexts(l, m).flatMap((each) => {
    if (each.state === "live" || (each.state === "done" && each.room)) throw refuse(409, "late");
    return [each, ...(each.state === "done" ? after(l, each) : [])];
  });
}

/** a finished match changes: its players leave the matches after it, which it can't once one of those was drawn */
function reopen(l: Loaded, m: Match) {
  for (const each of after(l, m)) {
    if (each.room) closeBracketRoom(each.room);
    Object.assign(each, { ...BLANK, a: null, b: null });
  }
}

async function cancel(l: Loaded) {
  Object.assign(l.row, { state: "cancelled", ended: Date.now() });
  for (const match of l.matches) {
    if (match.state === "done") continue;
    if (match.room) closeBracketRoom(match.room);
    Object.assign(match, BLANK);
  }
  await save(l);
}

// what the requests do -------------------------------------------------------------------------------------------------

const between = ([low, high]: readonly [number, number]) =>
  v.pipe(v.number(), v.integer(), v.minValue(low), v.maxValue(high));
const Time = v.pipe(
  v.number(),
  v.integer(),
  v.minValue(0),
  v.check((time) => time < Date.now() + 366 * DAY),
);
const Settings = v.object({
  name: text(256),
  cap: between(CAP),
  seeding: v.picklist(["rks", "random"]),
  wait: between(WAIT),
  third: v.boolean(),
  rounds: v.record(
    v.picklist(roundSizes(CAP[1]).map(String)),
    v.object({ ...DuelSet, at: v.optional(Time) }),
  ),
});
type Settings = v.InferOutput<typeof Settings>;
const Join = v.object({ code: text(16), IN: Pool, AT: Pool });
const at = { round: count(16), slot: count(CAP[1]) };
const Change = v.variant("t", [
  v.object({ t: v.literal("settings"), ...v.partial(Settings).entries }),
  v.object({ t: v.picklist(["code", "close", "reopen", "start", "cancel", "leave"]) }),
  v.object({ t: v.literal("seed"), seeding: Settings.entries.seeding }),
  v.object({ t: v.literal("swap"), a: text(16), b: text(16) }),
  v.object({ t: v.literal("staff"), player: text(64), on: v.boolean() }),
  v.object({ t: v.literal("remove"), player: text(16) }),
  v.object({ t: v.literal("lose"), ...at, player: text(16) }),
  v.object({ t: v.literal("replay"), ...at, what: v.picklist(["song", "match"]) }),
  v.object({ t: v.literal("pause"), on: v.boolean() }),
  // a whole round without a slot, right away without a time
  v.object({
    t: v.literal("time"),
    round: at.round,
    slot: v.optional(at.slot),
    at: v.optional(Time),
  }),
]);
type Change = v.InferOutput<typeof Change>;

const nameOf = (typed: string, host: PlayerName) =>
  clean(typed.replace(URLS, " "), NAME_LENGTH) || `${host.name}'s tournament`;

function roundsFor(cap: number, rounds: Settings["rounds"]) {
  const kept = roundSizes(cap).map((size) => [size, rounds[size]] as const);
  if (kept.some(([, round]) => !round)) throw HTTPError.status(400, "A round has no settings");
  return Object.fromEntries(kept) as Row["rounds"];
}

const slow = (id: string, kind: "create" | "join" | "change") => {
  if (limited(id, kind)) throw refuse(429, "slow");
};

// says who the player is: their game may know them by an older name
const answer = async (id: string, me: string) => ({ ...(await tournamentView(id, drawn)), me });

export async function create(event: H3Event) {
  const { key, body, found } = await signedRival(event);
  slow(found.id, "create");
  const { name, rounds, ...settings } = signedJson(Settings, body);
  const row = {
    ...settings,
    id: code(),
    code: code(),
    name: nameOf(name, found),
    rounds: roundsFor(settings.cap, rounds),
    host: key,
    state: "open" as const,
    created: Date.now(),
  };
  return turn(async () => {
    const hosting = and(eq(t.tournaments.host, key), isNull(t.tournaments.ended));
    if (await db.$count(t.tournaments, hosting)) throw refuse(409, "hosting");
    await db.insert(t.tournaments).values(row);
    log.info("tournament.create", { tournament: row.id, player: found.id });
    return answer(row.id, found.id);
  });
}

export async function join(event: H3Event) {
  const { key, body, found } = await signedRival(event);
  slow(found.id, "join");
  const { code, IN, AT } = signedJson(Join, body);
  return turn(async () => {
    const [row] = await db
      .select({ id: t.tournaments.id })
      .from(t.tournaments)
      .where(eq(t.tournaments.code, code.trim().toUpperCase()));
    const l = row && (await load(row.id));
    if (!l) throw refuse(404, "unknown");
    if (l.row.removed.includes(found.id)) throw refuse(403, "out");
    if (l.row.state !== "open") throw refuse(409, "closed");
    const joined = l.players.some((each) => each.id === found.id);
    if (!joined && l.players.length >= l.row.cap) throw refuse(409, "full");
    const pool = pooled(IN, AT);
    const player = { tournament: row!.id, player: key, joined: Date.now(), seed: null, rks: 0 };
    if (!joined) l.players.push({ ...player, id: found.id });
    await rank(l);
    const { tournament_players: players } = t;
    await db
      .insert(players)
      .values({ ...player, pool })
      .onConflictDoUpdate({ target: [players.tournament, players.player], set: { pool } });
    await save(l);
    log.info("tournament.join", { tournament: row!.id, player: found.id });
    return answer(row!.id, found.id);
  });
}

// the players' RKS as it is now
async function rank({ players }: Loaded) {
  const keys = players.map((each) => each.player);
  const rows = await db
    .select({ id: t.players.id, rks: t.players.rks })
    .from(t.players)
    .where(inArray(t.players.key, keys));
  const rks = new Map(rows.map((row) => [row.id, row.rks]));
  for (const each of players) each.rks = rks.get(each.id) ?? 0;
}

export async function change(event: H3Event, id: string) {
  const { key, body, found } = await signedRival(event);
  slow(found.id, "change");
  const m = signedJson(Change, body);
  await turn(async () => {
    const l = await load(id);
    if (!l) throw HTTPError.status(404);
    await catchUp(l);
    await act(l, found, key, m);
    log.info("tournament.change", { tournament: id, player: found.id, change: m.t });
  });
  // a match decided is followed in the turn after this one
  return turn(() => answer(id, found.id));
}

async function act(l: Loaded, who: PlayerName, key: Uint8Array, m: Change) {
  const { row } = l;
  const host = playerId(row.host) === who.id;
  const helps = host || l.staff.includes(who.id);
  const need = (may: boolean, ...states: Row["state"][]) => {
    if (!may) throw refuse(403, "role");
    if (states.length && !states.includes(row.state)) throw refuse(409, "state");
  };
  switch (m.t) {
    case "settings": {
      need(host, "open", "seeded", "running");
      const { t: _, name, rounds, ...rest } = m;
      if (row.state === "running") {
        // only the rounds still to come
        const began = l.matches.filter((each) => each.state !== "pending");
        const sizes = new Set(began.map((each) => String(sizeOf(row, each))));
        if (name !== undefined || Object.keys(rest).length) throw refuse(409, "state");
        if (Object.keys(rounds ?? {}).some((size) => sizes.has(size))) throw refuse(409, "state");
      }
      if (rest.cap !== undefined && rest.cap < l.players.length) throw refuse(409, "cap");
      Object.assign(row, rest, name !== undefined && { name: nameOf(name, who) });
      // games older than random songs leave it out
      const sent = Object.entries(rounds ?? {}).map(([size, round]) => [
        size,
        { random: row.rounds[size]?.random, ...round },
      ]);
      row.rounds = roundsFor(row.cap, { ...row.rounds, ...Object.fromEntries(sent) });
      if (row.state === "seeded" && (rest.third !== undefined || rest.seeding !== undefined))
        rest.seeding ? seed(l, rest.seeding) : build(l);
      return row.state === "running" ? advance(l) : save(l);
    }
    case "code":
      need(host, "open", "seeded");
      Object.assign(row, { code: code(), removed: [] });
      return save(l);
    case "close":
      need(host, "open");
      await rank(l);
      seed(l, row.seeding);
      row.state = "seeded";
      return save(l);
    case "reopen":
      need(host, "seeded");
      for (const each of l.players) each.seed = null;
      Object.assign(row, { state: "open", size: 0 });
      l.matches = [];
      return save(l);
    case "seed":
      need(host, "seeded");
      seed(l, m.seeding);
      return save(l);
    case "swap": {
      need(host, "seeded");
      const [a, b] = [m.a, m.b].map((id) => l.players.find((each) => each.id === id));
      if (!a || !b) throw refuse(404, "unknown");
      [a.seed, b.seed] = [b.seed, a.seed];
      build(l);
      return save(l);
    }
    case "start":
      need(host, "seeded");
      if (l.players.length < 2) throw refuse(409, "few");
      row.started = Date.now();
      return advance(l);
    case "cancel":
      need(host, "open", "seeded", "running");
      return cancel(l);
    case "staff": {
      need(host);
      const helper = await keyFor(m.player);
      const id = helper && playerId(helper);
      const joined = l.players.some((each) => each.id === id);
      if (!helper || id === who.id || (m.on && !joined)) throw refuse(404, "unknown");
      return setStaff(l, helper, m.on);
    }
    case "leave":
    case "remove": {
      const id = m.t === "remove" ? m.player : who.id;
      const gone = l.players.find((each) => each.id === id);
      // a player can't leave once it's running, then it's the staff they leave
      if (m.t === "leave" && l.staff.includes(who.id) && (!gone || row.state === "running"))
        return setStaff(l, key, false);
      need(m.t === "leave" || helps, "open", "seeded");
      if (!gone) throw refuse(404, "unknown");
      l.players.splice(l.players.indexOf(gone), 1);
      const { tournament_players: players } = t;
      await db
        .delete(players)
        .where(and(eq(players.tournament, row.id), eq(players.player, gone.player)));
      if (row.state === "seeded") {
        for (const each of l.players) if (each.seed! > gone.seed!) each.seed!--;
        build(l);
      }
      if (m.t === "remove") {
        row.removed = [...row.removed, gone.id];
        await noted(l, key, "remove", 0, 0, gone.player);
      }
      return save(l);
    }
    case "lose":
    case "replay": {
      const match = find(l, m.round, m.slot);
      if (!match) throw refuse(404, "unknown");
      const plays = match.a === who.id || match.b === who.id;
      const own = m.t === "lose" && plays && m.player === who.id && match.state !== "done";
      need(own || (helps && !plays), "running", "done");
      if (m.t === "lose") {
        const lost = match.winner && match.winner !== m.player;
        if (lost && (m.player === match.a || m.player === match.b)) return;
        await lose(l, match, m.player, own);
        if (!own) await noted(l, key, "lose", m.round, m.slot, keyIn(l, m.player));
      } else {
        await replay(l, match, m.what);
        await noted(l, key, m.what, m.round, m.slot);
      }
      return announce(topics.tournament(row.id));
    }
    case "pause":
      need(helps, "running");
      if (row.paused === m.on) return;
      row.paused = m.on;
      if (m.on) l.matches.filter(waiting).forEach(hold);
      await noted(l, key, m.on ? "pause" : "resume", 0, 0);
      return advance(l);
    case "time": {
      const { round, slot, at: time } = m;
      const moved = l.matches.filter(
        (each) => each.round === round && (slot === undefined || each.slot === slot),
      );
      const plays = slot !== undefined && moved.some(({ a, b }) => a === who.id || b === who.id);
      need(helps && !plays, "running");
      if (!moved.length) throw refuse(404, "unknown");
      const still = moved.filter((each) => each.state === "pending" || waiting(each));
      if (!still.length) throw refuse(409, "began");
      if (slot === undefined) row.rounds[row.size / 2 ** (round - 1)]!.at = time;
      for (const each of still) {
        each.at = slot === undefined ? null : (time ?? 0);
        if (each.state === "open" && timeOf(row, each) > Date.now()) hold(each);
      }
      await noted(l, key, slot === undefined ? "round" : "time", round, slot ?? 0);
      return advance(l);
    }
  }
}

async function setStaff(l: Loaded, player: Uint8Array, on: boolean) {
  const { tournament_staff: staff } = t;
  const tournament = l.row.id;
  if (on) await db.insert(staff).values({ tournament, player }).onConflictDoNothing();
  else
    await db.delete(staff).where(and(eq(staff.tournament, tournament), eq(staff.player, player)));
  const others = l.staff.filter((id) => id !== playerId(player));
  l.staff = on ? [...others, playerId(player)] : others;
  tellStaff(l);
  return announce(topics.tournament(tournament));
}

async function lose(l: Loaded, match: Match, player: string, own: boolean) {
  const { a, b, state, room } = match;
  if (!a || !b) throw refuse(409, "state");
  if (player !== a && player !== b) throw refuse(404, "unknown");
  const why = own ? "left" : "staff";
  if (state === "open" || state === "live") {
    if (!decide(room!, { t: "lose", player, why })) throw refuse(409, "state");
    return;
  }
  if (state === "done") reopen(l, match);
  else Object.assign(match, { state: "done", ended: Date.now() });
  Object.assign(match, { winner: player === a ? b : a, why });
  await advance(l);
}

async function replay(l: Loaded, match: Match, what: "song" | "match") {
  const { a, b, state, room } = match;
  if (what === "song") {
    if (state !== "live" || !decide(room!, { t: "song" })) throw refuse(409, "now");
    return;
  }
  if (!a || !b || (state !== "live" && state !== "done")) throw refuse(409, "state");
  if (state === "live") {
    if (!decide(room!, { t: "match" })) throw refuse(409, "now");
    match.state = "open";
    if (l.row.paused) hold(match);
    return save(l);
  }
  reopen(l, match);
  if (room) closeBracketRoom(room);
  Object.assign(match, BLANK);
  await advance(l);
}

const noted = (
  { row }: Loaded,
  by: Uint8Array,
  what: Decision["what"],
  round: number,
  slot: number,
  player?: Uint8Array,
) =>
  db.insert(t.tournament_decisions).values({
    tournament: row.id,
    round,
    slot,
    what,
    player,
    at: Date.now(),
    by,
  });

// what's shown ---------------------------------------------------------------------------------------------------------

async function drawn(id: string): Promise<TournamentView | undefined> {
  const l = await load(id);
  if (!l) return undefined;
  const { code, host, removed, changed, ...row } = l.row;
  const {
    tournament_decisions: decisions,
    tournament_staff: staff,
    tournament_players: players,
  } = t;
  const [pools, helping, decided] = await Promise.all([
    db
      .select({ key: players.player, pool: players.pool })
      .from(players)
      .where(eq(players.tournament, id)),
    db.select({ key: staff.player }).from(staff).where(eq(staff.tournament, id)),
    db.select().from(decisions).where(eq(decisions.tournament, id)).orderBy(decisions.id),
  ]);
  const names = await named([
    host,
    ...l.players.map((each) => each.player),
    ...helping.map((each) => each.key),
    ...decided.flatMap((each) => (each.player ? [each.by, each.player] : [each.by])),
  ]);
  const nameOf = (key: Uint8Array) => names.get(playerId(key))!;
  const poolOf = new Map(pools.map(({ key, pool }) => [playerId(key), pool]));
  const ranges = Object.entries(l.row.rounds).map(
    ([size, { range }]) => [size, range] as [string, typeof range],
  );
  return {
    ...row,
    host: nameOf(host),
    staff: helping.map((each) => nameOf(each.key)),
    players: l.players
      .toSorted((a, b) => (a.seed ?? 0) - (b.seed ?? 0))
      .map(({ id, player, seed, rks }) => ({
        player: nameOf(player),
        seed,
        rks,
        charts: countsIn(poolOf.get(id) ?? [], ranges),
      })),
    matches: l.matches,
    decisions: decided.map(({ id: _, tournament, by, player, ...each }) => ({
      ...each,
      by: nameOf(by),
      player: player ? nameOf(player) : undefined,
    })),
  };
}

// games read the one they show every few seconds, and names change without a word. each write is in this process, whose
// `announce` drops the answer without the broker
const kept = cached(drawn, { ttl: MINUTE, always: true });
whenChanged(topics.tournament(""), (id) => kept.drop((each) => each === id));

/** `read` is `drawn` right after a change, whose word may still be on its way */
export async function tournamentView(id: string, read: typeof drawn = kept) {
  const view = await read(id);
  return (
    view && {
      ...view,
      matches: view.matches.map((m) => ({
        ...m,
        live: m.room && m.state !== "done" ? bracketLive(m.room) : undefined,
      })),
    }
  );
}

/** those the site lists, the ones running first. one that didn't start is only known to who got its link */
export async function startedTournaments(): Promise<StartedTournament[]> {
  const { id, state, started, ended } = t.tournaments;
  const rows = await db
    .select({ id })
    .from(t.tournaments)
    .where(
      and(
        isNotNull(started),
        ne(state, "cancelled"),
        or(isNull(ended), gt(ended, Date.now() - SHOWN)),
      ),
    )
    .orderBy(desc(isNull(ended)), desc(started))
    .limit(LISTED);
  const views = await Promise.all(rows.map((row) => kept(row.id)));
  return views.map((view) => {
    const { id, name, host, state, paused, players, matches } = view!;
    const playing = matches.find((each) => each.state !== "done");
    return {
      id,
      name,
      host,
      state,
      paused,
      players: players.length,
      size: playing ? sizeOf(view!, playing) : 2,
      winner: championOf(view!),
    };
  });
}

/** the tournaments a player hosts, helps with or plays in, the newest first */
export async function mine(event: H3Event): Promise<TournamentSummary[]> {
  const { key, found } = await signedRival(event);
  const { tournaments, tournament_players: players, tournament_staff: staff } = t;
  const playing = db
    .select({ id: players.tournament })
    .from(players)
    .where(eq(players.player, key));
  const helping = db.select({ id: staff.tournament }).from(staff).where(eq(staff.player, key));
  const rows = await db
    .select({ id: tournaments.id, ended: tournaments.ended, code: tournaments.code })
    .from(tournaments)
    .where(
      or(
        eq(tournaments.host, key),
        inArray(tournaments.id, playing),
        inArray(tournaments.id, helping),
      ),
    )
    .orderBy(desc(tournaments.created));
  const recent = rows.filter(({ ended }) => !ended || Date.now() - ended < SHOWN);
  return Promise.all(
    recent.map(async ({ id, code }) => {
      const view = (await kept(id))!;
      const { name, state, paused, cap, matches } = view;
      const nameOf = (id: string) => view.players.find(({ player }) => player.id === id)!.player;
      const own = matches.filter(
        ({ a, b }) => state === "running" && a && b && (a === found.id || b === found.id),
      );
      const m =
        own.find((each) => each.room && each.state !== "done") ??
        own.find((each) => each.state === "pending");
      const against = m && (m.a === found.id ? m.b : m.a);
      const role = view.host.id === found.id;
      const helps = view.staff.some((each) => each.id === found.id);
      return {
        id,
        name,
        state,
        paused: paused || undefined,
        cap,
        players: view.players.length,
        role: role ? "host" : helps ? "staff" : "player",
        code: role || helps ? code : undefined,
        next: m && {
          room: m.room ?? undefined,
          at: m.room ? undefined : timeOf(view, m) || undefined,
          against: nameOf(against!),
          size: sizeOf(view, m),
          third: m.third,
        },
        winner: state === "done" ? championOf(view) : undefined,
      } satisfies TournamentSummary;
    }),
  );
}

// a crash loses the rooms, which a deploy hands over: their matches start again in new ones. those with a time wait for
// it again, or open when it came meanwhile
await turn(async () => {
  const running = await db
    .select({ id: t.tournaments.id })
    .from(t.tournaments)
    .where(eq(t.tournaments.state, "running"));
  for (const { id } of running) {
    const l = (await load(id))!;
    await catchUp(l);
    const gone = l.matches.filter(
      (m) => (m.state === "open" || m.state === "live") && !bracketLive(m.room!),
    );
    for (const m of gone) await open(l, m);
    tellStaff(l);
    await advance(l);
  }
});

setInterval(remind, MINUTE);

// one that never starts is canceled for its host to make another, unless a round has a time to come. then it leaves
// nothing to read once it's out of the game's list
const forget = () =>
  turn(async () => {
    const { id, state, started, ended, created, changed } = t.tournaments;
    const now = Date.now();
    const old = lt(sql`coalesce(${changed}, ${created})`, now - UNSTARTED);
    const rows = await db
      .select({ id })
      .from(t.tournaments)
      .where(and(isNull(started), isNull(ended), old));
    for (const row of rows) {
      const l = (await load(row.id))!;
      if (!Object.values(l.row.rounds).some((round) => round.at && round.at > now)) await cancel(l);
    }
    await db
      .delete(t.tournaments)
      .where(and(eq(state, "cancelled"), isNull(started), lt(ended, now - SHOWN)));
  }).catch((error) => log.error("tournaments.forget.failed", { error }));
void forget();
setInterval(forget, DAY);
