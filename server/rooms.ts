import { randomInt } from "node:crypto";
import type { Peer } from "crossws";
import { eq } from "drizzle-orm";
import * as v from "valibot";
import { catalogSong, gameSongId } from "../src/catalog";
import { replayHeader, totalOf, validMods } from "../src/coo";
import { FAN_LEVELS } from "../src/fancharts";
import { LEVELS } from "../src/modules";
import type { PlayerName } from "../src/plays";
import {
  byRank,
  DUEL_RANGE,
  type DuelBracket,
  type Match,
  type MatchPlay,
  type RoomChart,
  type RoomPage,
  type RoomPlayer,
  type RoomSummary,
  type RoomView,
  roomSize,
  validRange,
} from "../src/rooms";
import { topics } from "../src/topics";
import {
  type MatchWhy,
  type RoundSettings,
  sizeOf,
  type TournamentMatch,
} from "../src/tournaments";
import { type socketPlayer, socketRival } from "./auth";
import { peerAddress } from "./client";
import { db } from "./db";
import * as rules from "./duel";
import { moved } from "./friends";
import { takeOver } from "./handover";
import { judgeMatch } from "./judging";
import { log } from "./log";
import { keepMatch, matchesOf } from "./matches";
import { clean } from "./players";
import { announce, queueMatch } from "./queue";
import * as t from "./schema";
import { serial } from "./serial";
import { Auth, Base64, count, fail, failed, greet, heard, hex, send, text } from "./socket";

// wire protocol: see the wiki's Rooms.md
// rooms change without awaiting the database so actions keep their order, only auth and `freeId` await it

const ROOM_NAME = 24;
const ROOM_QUEUE = 20;
const ROOM_QUEUE_EACH = 3;
const ROOM_SPECTATORS = 8;
const BRACKET_SPECTATORS = 64;
const LISTED = 5; // of those, the ones everyone sees: a room's screen has 8 rows
const ROOM_WATCHERS = 512;
const ROOM_CHAT = 200;

const DOMAIN = "phigros.tools rooms v1\0"; // the same key signs requests and replays
const MAX_ROOMS = 500;
// a long song's frames take about a tenth of this
export const STREAM = 4_000_000;
const GUESS_PAUSE = 1000;
const AWAY = 30_000;
const MATCH_LIMIT = 20 * 60_000;
const MAX_MESSAGE = 65_536; // a pool is the longest, `Base64` and `text` keep their own limits
const DUEL_PROTOCOL = 5; // older games can only watch a 1v1
const QUIET = 40_000; // without a frame of a 1v1's song: its game gives up by itself after 30 s, unless it's closed
const BACK = 10_000; // a 1v1's song never starts sooner once an away player is back
const SCORES_PUSH = 1000;
const CHAT_PAUSE = 500;
export const ID_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
// a scheme or www. and what follows, or anything ending like a domain
export const URLS =
  /(?:[a-z][a-z\d+.-]*:\/\/|www\.)\S*|[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}(?:\/\S*)?/giu;

type Timer = ReturnType<typeof setTimeout>;

interface Seat {
  player: PlayerName;
  key: Uint8Array;
  room: Room;
  // undefined while the connection is down, then `away` removes the seat
  peer?: Peer;
  away?: Timer;
  // when `away` runs
  leaves?: number;
  // gives up the song of a 1v1 whose frames stopped
  quiet?: Timer;
  ready: boolean;
  // the chart's level and mods as added, until the player picks their own
  level: string;
  mods: number;
  able: boolean;
  downloading?: boolean;
  watching: boolean;
  follows: string;
  playing: boolean;
  score: number;
  accuracy: number;
  combo: number;
  chatted: number;
  protocol: number;
  // the charts they have unlocked, told in a 1v1's room
  pool?: string[];
}

interface Watcher {
  peer: Peer;
  room: Room;
  follows: string;
}

interface Room {
  id: string;
  name: string;
  password: string;
  host: string;
  // in join order: the first one left becomes host
  seats: Seat[];
  banned: Set<string>;
  // friends of its players, who join without the password
  invited: Set<string>;
  chart: RoomChart | null;
  played: boolean;
  queue: RoomChart[];
  entries: number;
  last: Match | null;
  playing: boolean;
  results: { player: PlayerName; key: Uint8Array; result: Omit<MatchPlay, "player" | "rank"> }[];
  // the match's, which tells it from the others
  seed?: number;
  // by player id, kept for late followers and for the worker to judge
  streams: Map<string, Stream>;
  watchers: Set<Watcher>;
  limit?: Timer;
  pushing?: Timer;
  listed: string;
  // a 1v1's room plays what its rules say (duel.ts) instead of a queue
  duel?: rules.Duel;
  // the time before its song as a player went away
  left?: number;
  // runs at `armed`, the duel's deadline
  clock?: Timer;
  armed?: number | null;
  // a tournament's match: its two players' ids, its staff's, when one who isn't there loses, who got more time to
  // come back, and how it ended
  bracket?: DuelBracket & {
    players: [string, string];
    staff: string[];
    wait: number;
    until: number;
    spared?: string[];
    done?: Outcome;
  };
}

type Who = NonNullable<Awaited<ReturnType<typeof socketPlayer>>> & { protocol: number };
// a stream cut past `STREAM` misses its end, so it can't be judged
type Stream = { chunks: string[]; size: number; cut?: true };

interface Session {
  nonce: string;
  who?: Who;
  turn: ReturnType<typeof serial>;
}

const rooms = new Map<string, Room>();
const seated = new Map<string, Seat>(); // by player id: a player sits in one room
const sessions = new Map<Peer, Session>();
const watching = new Map<Peer, Watcher>();

const playersOf = (room: Room) => room.seats.filter((seat) => !seat.watching);

function drawable(room: Room) {
  const [a, b] = playersOf(room);
  return a?.pool && b?.pool ? rules.shared(a.pool, b.pool, room.duel!.range) : [];
}

function bracketOf(room: Room): DuelBracket | undefined {
  if (!room.bracket) return undefined;
  const { players, staff, wait, until, spared, done, ...shown } = room.bracket;
  return shown;
}

const duelView = (room: Room, duel: rules.Duel) => ({
  ...rules.view(duel, Date.now()),
  told: playersOf(room).flatMap((seat) => (seat.pool ? [seat.player.id] : [])),
  common: duel.phase === "waiting" ? rules.titles(drawable(room)) : 0,
  needs: rules.needs(duel.songs),
  bracket: bracketOf(room),
  staff: room.bracket?.staff,
});

const shownSeat = (seat: Seat): RoomPlayer => ({
  player: seat.player,
  ready: seat.ready,
  level: seat.level,
  mods: seat.mods,
  able: seat.able,
  downloading: seat.downloading,
  away: !seat.peer || undefined,
  back: seat.peer ? undefined : Math.max(0, seat.leaves! - Date.now()),
  watching: seat.watching,
  playing: seat.playing,
  score: seat.score,
  accuracy: seat.accuracy,
  combo: seat.combo,
});

// who chatted last is always listed, so the staff can remove them
function listed(room: Room) {
  if (!room.bracket) return room.seats;
  const spectators = room.seats.filter((seat) => seat.watching);
  const shown = spectators.toSorted((a, b) => b.chatted - a.chatted).slice(0, LISTED);
  return [...playersOf(room), ...spectators.filter((seat) => shown.includes(seat))];
}

function view(room: Room): RoomView {
  const seats = listed(room);
  return {
    id: room.id,
    name: room.name,
    locked: room.password !== "",
    host: room.host,
    playing: room.playing,
    chart: room.chart,
    queue: room.queue,
    players: seats.map(shownSeat),
    watchers: room.watchers.size + room.seats.length - seats.length,
    last: room.last,
    duel: room.duel && duelView(room, room.duel),
  };
}

// the room as a seat's game hears it: one always finds its own player in it
function viewFor(seat: Seat, shown = view(seat.room)): RoomView {
  if (shown.players.some(({ player }) => player.id === seat.player.id)) return shown;
  return { ...shown, players: [...shown.players, shownSeat(seat)] };
}

const players = (room: Room) => playersOf(room).length;

function summary(room: Room): RoomSummary {
  const locked = room.password !== "";
  return {
    id: room.id,
    name: room.name,
    locked,
    playing: room.playing,
    players: players(room),
    chart: locked ? null : room.chart,
    duel: room.duel && {
      range: room.duel.range,
      songs: room.duel.songs,
      random: room.duel.random,
      bracket: bracketOf(room),
    },
  };
}

function publish(room: Room, shown: RoomView) {
  clearTimeout(room.pushing);
  room.pushing = undefined;
  if (!room.password) void announce(topics.room(room.id), "room", JSON.stringify(shown));
  const listed = JSON.stringify(summary(room));
  if (listed === room.listed) return;
  room.listed = listed;
  void announce(topics.rooms);
  void announce(topics.adminState);
}

// the side of a match being played
function sideOf({ room, player }: Seat): rules.Side | undefined {
  const { duel } = room;
  if (!duel?.players || duel.phase === "waiting") return undefined;
  const at = duel.players.findIndex(({ id }) => id === player.id);
  return at < 0 ? undefined : (at as rules.Side);
}

const awayFor = (seat: Seat) => (sideOf(seat) === undefined ? AWAY : rules.LIMITS.away);

function expect(seat: Seat) {
  clearTimeout(seat.away);
  const wait = awayFor(seat);
  seat.leaves = Date.now() + wait;
  seat.away = setTimeout(() => leave(seat), wait);
}

const bothTold = (room: Room) => playersOf(room).filter((seat) => seat.pool).length === 2;

// the room's chart follows the duel's, and the time before a song stops while a player is away
function stage(room: Room, duel: rules.Duel) {
  const { bracket } = room;
  if (bracket && !bracket.done && duel.phase === "waiting") {
    if (!bothTold(room)) duel.deadline = bracket.until;
    else if (duel.deadline === bracket.until) duel.deadline = Date.now() + rules.LIMITS.autostart;
  }
  if (room.playing) return;
  const { phase, rounds, round } = duel;
  const entry = phase === "waiting" || phase === "choosing" ? undefined : rounds[round]!.entry;
  if (entry !== room.chart?.entry) {
    const card = duel.cards.find((each) => each.entry === entry);
    turn(
      room,
      card
        ? {
            entry: card.entry,
            song: card.song,
            id: card.id,
            level: card.level,
            mods: 0,
            by: card.by ?? "",
          }
        : null,
    );
  }
  if (phase !== "ready") return;
  if (playersOf(room).every((seat) => seat.peer))
    duel.deadline ??= Date.now() + Math.max(BACK, room.left ?? 0);
  else if (duel.deadline !== null) {
    room.left = duel.deadline - Date.now();
    duel.deadline = null;
  }
}

function wind(room: Room, duel: rules.Duel) {
  if (duel.deadline === room.armed) return;
  clearTimeout(room.clock);
  room.armed = duel.deadline;
  if (duel.deadline === null) return;
  room.clock = setTimeout(() => {
    if (duel.phase === "ready") play(room, duel);
    else if (duel.phase === "waiting") arrive(room, duel);
    else rules.expire(duel, Date.now());
    settle(room);
  }, duel.deadline - Date.now());
}

function push(room: Room) {
  if (room.duel) {
    stage(room, room.duel);
    wind(room, room.duel);
  }
  const shown = view(room);
  const text = JSON.stringify({ t: "room", room: shown });
  for (const { peer } of room.watchers) peer.send(text);
  for (const seat of room.seats) {
    const own = viewFor(seat, shown);
    seat.peer?.send(own === shown ? text : JSON.stringify({ t: "room", room: own }));
  }
  publish(room, shown);
}

// a room with a password keeps what it plays out of the log
const played = (room: Room, { song, level, mods }: RoomChart) =>
  room.password ? {} : { song, difficulty: level, mods };

// a new chart resets `able`: older games resend it only when the song or level changed
function turn(room: Room, chart: RoomChart | null) {
  const same =
    room.chart?.id === chart?.id &&
    room.chart?.level === chart?.level &&
    room.chart?.file === chart?.file;
  room.chart = chart;
  room.played = false;
  for (const seat of room.seats) {
    seat.ready = seat.downloading = false;
    seat.able ||= !same;
    if (chart) Object.assign(seat, { level: chart.level, mods: chart.mods });
  }
}

// the level a game played is the one its stream names, which isn't the room's when the game started another
function playedLevel(room: Room, data: string) {
  try {
    const header = replayHeader(Buffer.from(data, "base64"));
    const ours = gameSongId(header.id) === room.chart?.song || header.id === room.chart?.song;
    return ours && v.is(v.picklist(FAN_LEVELS), header.difficulty) ? header.difficulty : undefined;
  } catch {
    return undefined; // not a replay: the worker finds it unverified
  }
}

function ended(room: Room, duel: rules.Duel) {
  const { phase, winner, why, players } = duel;
  if (phase !== "waiting") return;
  log.info("room.duel.end", { room: room.id, why: why ?? winner });
  if (!room.bracket) return;
  if (winner === "draw") drawSongs(room, duel);
  else decided(room, duel, players![winner!].id, why!);
}

export type Outcome = { winner: string | null; why: MatchWhy; duel: ReturnType<typeof rules.view> };
// what server/tournaments.ts does of its matches: this module can't import it back
const told: {
  drawn?: (bracket: DuelBracket, room: string) => void;
  decided?: (bracket: DuelBracket, room: string, outcome: Outcome) => void;
} = {};
export const whenBracket = (does: typeof told) => Object.assign(told, does);

function decided(room: Room, duel: rules.Duel, winner: string | null, why: MatchWhy) {
  const outcome = { winner, why, duel: rules.view(duel, Date.now()) };
  room.bracket!.done = outcome;
  duel.deadline = null;
  told.decided?.(bracketOf(room)!, room.id, outcome);
}

// the time for a tournament's players to come is up: a match starts, or who isn't there loses
function arrive(room: Room, duel: rules.Duel) {
  if (bothTold(room)) return drawSongs(room, duel);
  const here = playersOf(room);
  const [one, two] = here.some((seat) => seat.pool) ? here.filter((seat) => seat.pool) : here;
  decided(room, duel, one && !two ? one.player.id : null, "absent");
}

// what a song of a 1v1 counts for, judged again from its stream. nothing unless it's a whole play of the chart
function countOf(room: Room, player: string, streams: Room["streams"]): rules.Play | null {
  const result = room.results.find((each) => each.player.id === player)?.result;
  const { chunks = [], cut } = streams.get(player) ?? {};
  if (!result) return null;
  const refused = (reason: unknown) => {
    log.warn("room.duel.refused", { room: room.id, player, reason });
    return null;
  };
  if (!chunks.length || cut) return refused("no stream");
  try {
    const { song, level, mods } = room.chart!;
    const { judged, broken } = judgeMatch({ song, level, mods, result, chunks });
    if (broken) return refused(broken);
    if (!judged) return refused("no chart");
    const { perfect, good, bad, miss, score } = judged.result.replayed;
    return { perfect, good, bad, miss, score };
  } catch (error) {
    return refused(error); // chunks that aren't a replay
  }
}

function finish(room: Room) {
  clearTimeout(room.limit);
  room.playing = false;
  for (const seat of room.seats) seat.ready = seat.playing = false;
  const streams = new Map(room.streams);
  room.streams.clear();
  const chart = room.chart!;
  if (room.duel?.phase === "playing") {
    const [a, b] = room.duel.players!.map(({ id }) => countOf(room, id, streams));
    rules.played(room.duel, [a!, b!], Date.now());
    ended(room, room.duel);
  }
  const order = byRank(chart.song);
  const results = room.results.sort((a, b) => order(a.result, b.result));
  room.results = [];
  room.played = true;
  if (room.queue.length) turn(room, room.queue.shift()!);
  if (!results.length) return;
  const match: Match = {
    id: 0,
    song: chart.song,
    level: chart.level,
    mods: chart.mods,
    date: Date.now(),
    plays: results.map(({ player, result }, index) => ({ ...result, player, rank: index + 1 })),
  };
  room.last = match;
  const kept = !room.password && catalogSong(chart.song) !== undefined;
  log.info("room.match.finish", {
    room: room.id,
    plays: results.length,
    kept,
    ...played(room, chart),
  });
  if (!kept) return;
  const plays = results.map(({ key, result: { total, ...result } }, place) => ({
    ...result,
    key,
    place,
  }));
  // not awaited: the room goes on while the match is saved, then queued for judging
  keepMatch(room, match, plays)
    .then(() =>
      queueMatch(
        results.flatMap(({ player, key, result }) => {
          const stream = streams.get(player.id);
          if (!stream?.chunks.length || stream.cut) return [];
          const { score, maxcombo, perfect, good, bad, miss, level, mods } = result;
          return {
            match: match.id,
            room: room.id,
            key: Buffer.from(key).toString("hex"),
            song: chart.song,
            level,
            mods,
            result: { score, maxcombo, perfect, good, bad, miss },
            chunks: stream.chunks,
          };
        }),
      ),
    )
    .catch((error) => log.error("room.match.lost", { room: room.id, error }));
}

function close(room: Room) {
  log.info("room.close", { room: room.id });
  clearTimeout(room.limit);
  clearTimeout(room.pushing);
  clearTimeout(room.clock);
  rooms.delete(room.id);
  for (const watcher of room.watchers) {
    watching.delete(watcher.peer);
    send(watcher.peer, { t: "room", room: null });
  }
  void announce(topics.rooms);
  void announce(topics.adminState);
  void announce(topics.room(room.id));
}

function settle(room: Room) {
  if (room.playing && !room.seats.some((seat) => seat.playing)) finish(room);
  if (room.seats.length || (room.bracket && !room.bracket.done)) push(room);
  else close(room);
}

function giveUp(seat: Seat) {
  // the accuracy of a few notes would rank above those still playing
  Object.assign(seat, { playing: false, score: 0, accuracy: 0, combo: 0 });
  settle(seat.room);
}

// a phone keeps the connection of a game left for its home screen, which then says nothing of the song
function listen(seat: Seat) {
  clearTimeout(seat.quiet);
  if (!seat.room.duel || !seat.playing) return;
  seat.quiet = setTimeout(() => {
    if (!seat.playing) return;
    if (seat.peer) giveUp(seat);
    else listen(seat); // `away` waits for it
  }, QUIET);
}

// who leaves a tournament's match before its songs are drawn may come back to it once, even if its time is up
function spare({ room: { bracket, duel }, player, watching }: Seat) {
  const until = Date.now() + rules.LIMITS.away;
  if (!bracket || bracket.done || watching || duel!.phase !== "waiting") return;
  if (bracket.until >= until || bracket.spared?.includes(player.id)) return;
  bracket.spared = [...(bracket.spared ?? []), player.id];
  bracket.until = until;
}

function leave(seat: Seat) {
  const room = seat.room;
  const side = sideOf(seat);
  clearTimeout(seat.away);
  clearTimeout(seat.quiet);
  seated.delete(seat.player.id);
  moved(seat.player.id);
  room.seats.splice(room.seats.indexOf(seat), 1);
  send(seat.peer, { t: "room", room: null });
  if (room.host === seat.player.id && room.seats.length) room.host = room.seats[0]!.player.id;
  if (side !== undefined) {
    rules.forfeit(room.duel!, side, "left");
    ended(room, room.duel!);
  } else spare(seat);
  settle(room);
}

// never reuse an id that had matches, so a new room can't take an old room's page
async function freeId(): Promise<string> {
  for (;;) {
    const id = Array.from({ length: 6 }, () => ID_LETTERS[randomInt(ID_LETTERS.length)]).join("");
    const had = await db.select().from(t.matches).where(eq(t.matches.room, id)).limit(1);
    if (!had.length && !rooms.has(id)) return id;
  }
}

function sit(room: Room, who: Who, peer: Peer, spectating: boolean) {
  const seat: Seat = {
    player: who.player,
    key: who.key,
    room,
    peer,
    ready: false,
    level: room.chart?.level ?? "",
    mods: room.chart?.mods ?? 0,
    able: true,
    watching: spectating,
    follows: "",
    playing: false,
    score: 0,
    accuracy: 0,
    combo: 0,
    chatted: 0,
    protocol: who.protocol,
  };
  room.seats.push(seat);
  seated.set(seat.player.id, seat);
  moved(seat.player.id);
  push(room);
}

const Score = count(1_000_000);
const Notes = count(100_000);
const Accuracy = v.pipe(v.number(), v.minValue(0), v.maxValue(100));
export const DuelSet = {
  range: v.pipe(v.tuple([count(200), count(200)]), v.check(validRange)),
  songs: v.picklist([3, 5]),
  random: v.optional(v.boolean()),
};
export const Pool = v.pipe(v.array(text(128)), v.maxLength(1000));

const Message = v.variant("t", [
  Auth,
  v.object({
    t: v.literal("create"),
    name: text(256),
    password: text(64),
    mode: v.optional(v.object({ t: v.literal("duel"), ...DuelSet })),
  }),
  v.object({ t: v.literal("join"), room: text(16), password: text(64) }),
  v.object({ t: v.literal("leave") }),
  v.object({ t: v.literal("chart"), song: text(128), level: v.picklist(LEVELS), mods: v.number() }),
  v.object({
    t: v.literal("queue"),
    song: text(128),
    level: v.picklist(FAN_LEVELS),
    mods: v.number(),
    file: v.optional(hex(64)),
    title: v.optional(text(256)),
  }),
  v.object({ t: v.literal("unqueue"), entry: count(1_000_000) }),
  v.object({ t: v.literal("move"), entry: count(1_000_000), to: count(ROOM_QUEUE) }),
  v.object({ t: v.literal("pick"), level: v.picklist(FAN_LEVELS), mods: v.number() }),
  v.object({ t: v.literal("ready"), ready: v.boolean() }),
  v.object({
    t: v.literal("able"),
    able: v.boolean(),
    downloading: v.optional(v.boolean()),
  }),
  v.object({ t: v.literal("start") }),
  v.object({ t: v.literal("score"), score: Score, accuracy: Accuracy, combo: Notes }),
  v.object({
    t: v.literal("result"),
    score: Score,
    accuracy: Accuracy,
    maxcombo: Notes,
    perfect: Notes,
    good: Notes,
    bad: Notes,
    miss: Notes,
  }),
  v.object({ t: v.literal("quit") }),
  v.object({ t: v.literal("chat"), text: text(1024) }),
  v.object({ t: v.literal("kick"), player: text(16) }),
  v.object({ t: v.literal("host"), player: text(16) }),
  v.object({ t: v.literal("rename"), name: text(256) }),
  v.object({ t: v.literal("watch"), room: text(16), password: text(64) }),
  v.object({ t: v.literal("spectate"), spectate: v.boolean() }),
  v.object({ t: v.literal("frames"), data: Base64 }),
  v.object({ t: v.literal("follow"), player: text(16), from: count(100_000) }),
  v.object({ t: v.literal("duel"), ...DuelSet }),
  v.object({ t: v.literal("pool"), IN: Pool, AT: Pool }),
  v.object({ t: v.literal("choose"), entry: count(1_000_000) }),
  v.object({ t: v.literal("settle"), again: v.boolean() }),
]);
type Message = v.InferOutput<typeof Message>;

async function auth(peer: Peer, session: Session, m: Extract<Message, { t: "auth" }>) {
  const who = await socketRival(peer, "room", DOMAIN, session.nonce, m);
  if (!who) return;
  const found = who.player;
  session.who = { ...who, protocol: m.protocol };
  const seat = seated.get(found.id);
  // what was on its way as the connection dropped is lost: the game sends its play again from the part missing here
  const play = seat?.playing && {
    seed: seat.room.seed,
    parts: seat.room.streams.get(found.id)?.chunks.length ?? 0,
  };
  send(peer, { t: "welcome", player: found, play: play || undefined });
  // tell a reconnecting game whether it still has a room
  if (!seat) return send(peer, { t: "room", room: null });
  // same player on another connection: the old one is told and loses the seat
  if (seat.peer && seat.peer !== peer) fail(seat.peer, "elsewhere");
  clearTimeout(seat.away);
  seat.away = undefined;
  seat.peer = peer;
  seat.player = found;
  seat.protocol = m.protocol;
  if (seat.room.duel) {
    // a game opened again knows no room yet, which `start` needs
    send(peer, { t: "room", room: viewFor(seat) });
    begin(seat.room, seat.room.duel);
  }
  push(seat.room);
}

const nameOf = (typed: string, player: PlayerName) =>
  clean(typed.replace(URLS, " "), ROOM_NAME) || clean(player.name, ROOM_NAME);

function refuse(peer: Peer, action: string, code: string, room?: Room, player?: string) {
  log.warn("room.refused", { action, code, room: room?.id, player });
  fail(peer, code);
}

function make(
  given: Pick<Room, "id" | "name" | "password" | "host" | "duel" | "bracket">,
  mode?: string,
) {
  const room: Room = {
    ...given,
    seats: [],
    banned: new Set(),
    invited: new Set(),
    chart: null,
    played: false,
    queue: [],
    entries: 0,
    last: null,
    playing: false,
    results: [],
    streams: new Map(),
    watchers: new Set(),
    listed: "",
  };
  rooms.set(room.id, room);
  const { id, host, password } = room;
  log.info("room.create", { room: id, player: host || undefined, locked: password !== "", mode });
  return room;
}

async function create(peer: Peer, who: Who, m: Extract<Message, { t: "create" }>) {
  const { player } = who;
  const id = await freeId();
  const made = [...rooms.values()].filter((room) => !room.bracket).length;
  if (made >= MAX_ROOMS) return refuse(peer, "create", "rooms", undefined, player.id);
  const current = seated.get(player.id);
  if (current) leave(current);
  const { name, password, mode } = m;
  const duel = mode && rules.newDuel(mode);
  const room = make({ id, name: nameOf(name, player), password, host: player.id, duel }, mode?.t);
  sit(room, who, peer, false);
}

/** a tournament's match gets a room without a host, which waits for its players until `wait` ms from now */
export async function openBracketRoom(
  bracket: DuelBracket & { players: [string, string]; staff: string[]; wait: number },
  settings: RoundSettings,
) {
  const id = await freeId();
  const name = clean(bracket.name, ROOM_NAME);
  const until = Date.now() + bracket.wait;
  const duel = rules.newDuel(settings);
  push(make({ id, name, password: "", host: "", duel, bracket: { ...bracket, until } }, "bracket"));
  return id;
}

/** who may remove the spectators of a tournament's match, its host included */
export function bracketStaff(id: string, staff: string[]) {
  const room = rooms.get(id);
  if (!room?.bracket) return;
  room.bracket.staff = staff;
  push(room);
}

/** `why` is what its players are told, when they didn't ask for it */
export function closeBracketRoom(id: string, why?: string) {
  const room = rooms.get(id);
  if (!room) return;
  for (const seat of room.seats) {
    clearTimeout(seat.away);
    clearTimeout(seat.quiet);
    seated.delete(seat.player.id);
    moved(seat.player.id);
    // older games don't know these codes
    if (why && seat.peer && seat.protocol >= DUEL_PROTOCOL) fail(seat.peer, why);
    send(seat.peer, { t: "room", room: null });
  }
  close(room);
}

export function bracketLive(id: string): TournamentMatch["live"] {
  const room = rooms.get(id);
  if (!room?.duel) return undefined;
  const here = playersOf(room).flatMap((seat) => (seat.peer ? [seat.player.id] : []));
  const { phase, left } = rules.view(room.duel, Date.now());
  const stuck = phase === "waiting" && !room.bracket?.done && bothTold(room) && left === undefined;
  return { phase, here, left, stuck: stuck || undefined };
}

/** how a match ended, while its room is open */
export const bracketOutcome = (id: string) => rooms.get(id)?.bracket?.done;

/** what a tournament's staff decides of a match, false when it can't be now */
export function decide(
  id: string,
  what: { t: "lose"; player: string; why: "left" | "staff" } | { t: "song" | "match" },
) {
  const room = rooms.get(id);
  if (!room?.duel || !room.bracket || room.bracket.done) return false;
  const { duel, bracket } = room;
  if (what.t === "lose") {
    if (duel.phase === "waiting") {
      const winner = bracket.players.find((player) => player !== what.player)!;
      decided(room, duel, winner, what.why);
    } else {
      rules.forfeit(duel, duel.players![0].id === what.player ? 0 : 1, what.why);
      ended(room, duel);
    }
  } else if (what.t === "song") {
    if (!rules.replay(duel, Date.now())) return false;
  } else {
    if (room.playing) return false;
    room.duel = rules.newDuel(duel);
    bracket.until = Date.now() + bracket.wait;
    room.duel.deadline = bracket.until;
    for (const seat of room.seats) seat.ready = false;
  }
  settle(room);
  return true;
}

// one wrong password per second per address: brute force is slow, and a guesser only locks out themselves
const guessed = new Map<string, number>();
setInterval(() => {
  const now = Date.now();
  for (const [address, time] of guessed) if (now - time >= GUESS_PAUSE) guessed.delete(address);
}, 60_000).unref();

function admits(room: Room, peer: Peer, password: string) {
  if (!room.password) return true;
  // a game first joins without one, to hear whether it's asked: that's no guess
  if (!password) return false;
  const address = peerAddress(peer);
  const now = Date.now();
  if (now - (guessed.get(address) ?? 0) < GUESS_PAUSE) return false;
  if (password === room.password) return true;
  guessed.set(address, now);
  return false;
}

const seats = (room: Room, { player, protocol }: { player: PlayerName; protocol: number }) =>
  (room.bracket ? room.bracket.players.includes(player.id) : players(room) < roomSize(room)) &&
  (!room.duel || protocol >= DUEL_PROTOCOL);

function join(peer: Peer, who: Who, m: Extract<Message, { t: "join" }>) {
  const id = who.player.id;
  const room = rooms.get(m.room.toUpperCase());
  if (!room) return refuse(peer, "join", "gone", room, id);
  const current = seated.get(id);
  if (current?.room === room) return send(peer, { t: "room", room: viewFor(current) });
  if (room.banned.has(id)) return refuse(peer, "join", "kicked", room, id);
  if (!room.invited.has(id) && !admits(room, peer, m.password))
    return refuse(peer, "join", "password", room, id);
  // a room full of players still takes spectators
  const spectating = !seats(room, who);
  const most = room.bracket ? BRACKET_SPECTATORS : ROOM_SPECTATORS;
  if (spectating && room.seats.length - players(room) >= most)
    return refuse(peer, "join", "full", room, id);
  if (current) leave(current);
  log.info("room.join", { room: room.id, player: id, spectating });
  sit(room, who, peer, spectating);
}

function unwatch(peer: Peer) {
  const watcher = watching.get(peer);
  if (!watcher) return;
  watching.delete(peer);
  void announce(topics.adminState);
  watcher.room.watchers.delete(watcher);
  push(watcher.room);
}

function watch(peer: Peer, m: Extract<Message, { t: "watch" }>) {
  const room = rooms.get(m.room.toUpperCase());
  if (!room) return refuse(peer, "watch", "gone");
  if (!admits(room, peer, m.password)) return refuse(peer, "watch", "password", room);
  if (room.watchers.size >= ROOM_WATCHERS) return refuse(peer, "watch", "full", room);
  unwatch(peer);
  const watcher = { peer, room, follows: "" };
  watching.set(peer, watcher);
  void announce(topics.adminState);
  room.watchers.add(watcher);
  push(room);
}

// `from` skips the chunks a viewer already got before reconnecting
function follow(viewer: Seat | Watcher, { player, from }: { player: string; from: number }) {
  viewer.follows = player;
  for (const data of viewer.room.streams.get(player)?.chunks.slice(from) ?? [])
    send(viewer.peer, { t: "frames", player, data });
}

function limit(room: Room) {
  room.limit = setTimeout(() => {
    log.warn("room.match.timeout", { room: room.id });
    finish(room);
    push(room);
  }, MATCH_LIMIT);
}

// a seat whose connection is down wouldn't hear the start, so it doesn't play
const plays = (seat: Seat) => !seat.watching && seat.able && seat.peer !== undefined;

function start(room: Room, host: Seat) {
  const waits = (seat: Seat) => seat !== host && plays(seat) && !seat.ready;
  if (!room.chart || room.seats.some(waits) || !room.seats.some(plays)) return;
  launch(room, host.player.id);
  push(room);
}

function play(room: Room, duel: rules.Duel) {
  const could = room.seats.some(plays);
  duel.deadline = could ? null : Date.now() + rules.LIMITS.autostart;
  if (!could) return;
  duel.phase = "playing";
  launch(room, room.host);
}

// both of a 1v1 are ready: its songs are drawn, or the next one starts
function begin(room: Room, duel: rules.Duel) {
  const [a, b] = playersOf(room);
  if (room.playing || !a?.peer || !b?.peer || !a.ready || !b.ready) return;
  if (duel.phase === "ready") return play(room, duel);
  if (duel.phase === "waiting" && !room.bracket?.done) drawSongs(room, duel);
}

// a tournament's match widens its range until its players share enough songs, or waits for the staff
function drawSongs(room: Room, duel: rules.Duel) {
  const [a, b] = playersOf(room);
  const [lowest, highest] = DUEL_RANGE;
  let charts = drawable(room);
  while (rules.titles(charts) < rules.needs(duel.songs)) {
    const [low, high] = duel.range;
    duel.deadline = null;
    if (!room.bracket || (low === lowest && high === highest)) return;
    duel.range = [Math.max(lowest, low - 1), Math.min(highest, high + 1)];
    charts = drawable(room);
  }
  rules.draw(duel, [a!.player, b!.player], charts, () => ++room.entries, Date.now());
  for (const seat of room.seats) {
    seat.ready = false;
    if (!seat.peer) expect(seat); // its match began, which it has longer to come back to
  }
  if (room.bracket) told.drawn?.(bracketOf(room)!, room.id);
}

// "start" goes before the room update: a game told it plays without having started knows it was restarted
function launch(room: Room, player: string) {
  room.playing = true;
  room.results = [];
  room.streams.clear();
  for (const seat of room.seats) {
    seat.playing = plays(seat);
    seat.score = seat.accuracy = seat.combo = 0;
    listen(seat);
  }
  limit(room);
  log.info("room.match.start", {
    room: room.id,
    player,
    ...played(room, room.chart!),
  });
  room.seed = randomInt(1, 2 ** 32);
  const started = JSON.stringify({ t: "start", seed: room.seed });
  for (const seat of room.seats) if (seat.playing) seat.peer!.send(started);
}

type Added = { song: string; level: string; mods: number; file?: string; title?: string };

function added(seat: Seat, m: Added): RoomChart {
  const id = clean(m.song, 128);
  seat.room.entries += 1;
  return {
    song: gameSongId(id),
    id,
    level: m.level,
    mods: m.mods,
    ...(m.file && { file: m.file, title: clean(m.title ?? "", 128) || id }),
    entry: seat.room.entries,
    by: seat.player.id,
  };
}

// what only makes sense where players pick the room's charts
const FREE = ["chart", "queue", "unqueue", "move", "pick", "start"];

function act(seat: Seat, m: Message) {
  const room = seat.room;
  const { duel } = room;
  const host = room.host === seat.player.id;
  if (duel && FREE.includes(m.t)) return;
  switch (m.t) {
    case "leave":
      return leave(seat);
    // games older than the queue, where the host picks the room's chart
    case "chart":
      if (!host || room.playing || !validMods(m.mods, 0)) return;
      turn(room, added(seat, m));
      return push(room);
    case "queue": {
      // SP is a fan chart's level only
      if (!validMods(m.mods, 0) || (m.level === "SP" && !m.file)) return;
      const charts = room.chart ? [room.chart, ...room.queue] : [];
      const full =
        room.queue.length >= ROOM_QUEUE ||
        charts.filter((chart) => chart.by === seat.player.id).length >= ROOM_QUEUE_EACH;
      // a chart already played gives its place to the next one added
      if (room.chart && (room.playing || !room.played)) {
        if (full) return refuse(seat.peer!, "queue", "queue", room, seat.player.id);
        room.queue.push(added(seat, m));
      } else turn(room, added(seat, m));
      return push(room);
    }
    case "unqueue": {
      const taken = (chart: RoomChart) =>
        chart.entry === m.entry && (host || chart.by === seat.player.id);
      if (room.chart && taken(room.chart)) {
        if (room.playing) return;
        turn(room, room.queue.shift() ?? null);
      } else room.queue = room.queue.filter((chart) => !taken(chart));
      return push(room);
    }
    case "move": {
      const at = room.queue.findIndex((chart) => chart.entry === m.entry);
      if (!host || at < 0) return;
      room.queue.splice(m.to, 0, ...room.queue.splice(at, 1));
      return push(room);
    }
    case "pick":
      if (room.playing || !validMods(m.mods, 0) || (m.level === "SP" && !room.chart?.file)) return;
      // a fan chart has one level
      Object.assign(seat, {
        level: room.chart?.file ? room.chart.level : m.level,
        mods: m.mods,
        ready: false,
      });
      return push(room);
    case "ready":
      if (room.playing || !seat.able || seat.watching) return;
      if (duel && duel.phase !== "waiting" && duel.phase !== "ready") return;
      if (duel?.phase === "waiting") {
        const enough = room.bracket
          ? bothTold(room) && !room.bracket.done
          : rules.titles(drawable(room)) >= rules.needs(duel.songs);
        if (!enough) return;
      }
      seat.ready = m.ready;
      if (duel) begin(room, duel);
      return push(room);
    case "able":
      seat.able = m.able;
      seat.downloading = m.downloading;
      seat.ready &&= m.able;
      return push(room);
    case "start":
      if (host && !room.playing) start(room, seat);
      return;
    case "score": {
      if (!seat.playing) return;
      Object.assign(seat, { score: m.score, accuracy: m.accuracy, combo: m.combo });
      room.pushing ??= setTimeout(() => push(room), SCORES_PUSH);
      return;
    }
    case "result": {
      if (!seat.playing) return;
      const { score, accuracy, maxcombo, perfect, good, bad, miss } = m;
      const { level, mods } = seat;
      const total = totalOf(score, mods);
      room.results.push({
        player: seat.player,
        key: seat.key,
        result: { score, accuracy, maxcombo, perfect, good, bad, miss, level, mods, total },
      });
      Object.assign(seat, { playing: false, score, accuracy });
      return settle(room);
    }
    case "quit":
      if (seat.playing) giveUp(seat);
      return;
    case "chat": {
      const line = clean(m.text, ROOM_CHAT);
      const now = Date.now();
      if (!line || now - seat.chatted < CHAT_PAUSE) return;
      const shown = listed(room).includes(seat);
      seat.chatted = now;
      const { id, name } = seat.player;
      const told = JSON.stringify({ t: "chat", player: id, name, text: line });
      for (const each of room.seats) each.peer?.send(told);
      if (!shown) push(room);
      return;
    }
    case "spectate": {
      if (seat.playing || seat.watching === m.spectate || room.bracket) return;
      if (sideOf(seat) !== undefined) return;
      const full = m.spectate
        ? room.seats.length - players(room) >= ROOM_SPECTATORS
        : !seats(room, seat);
      if (full) return refuse(seat.peer!, "spectate", "full", room, seat.player.id);
      Object.assign(seat, { watching: m.spectate, ready: false, follows: "" });
      return push(room);
    }
    case "frames": {
      if (!seat.playing) return;
      listen(seat);
      const id = seat.player.id;
      const stream = room.streams.get(id) ?? { chunks: [], size: 0 };
      if (stream.cut || stream.size + m.data.length > STREAM) {
        room.streams.set(id, { ...stream, cut: true });
        return;
      }
      if (!stream.chunks.length) seat.level = playedLevel(room, m.data) ?? seat.level;
      stream.chunks.push(m.data);
      stream.size += m.data.length;
      room.streams.set(id, stream);
      const told = JSON.stringify({ t: "frames", player: id, data: m.data });
      for (const each of [...room.seats, ...room.watchers])
        if (each.follows === id) each.peer?.send(told);
      return;
    }
    case "follow":
      if (seat.watching) follow(seat, m);
      return;
    case "duel": {
      if (!duel || !host || duel.phase !== "waiting") return;
      const { t: _, ...settings } = m;
      Object.assign(duel, settings);
      for (const each of room.seats) each.ready = false;
      return push(room);
    }
    case "pool":
      if (duel?.phase !== "waiting" || seat.watching) return;
      seat.pool = rules.pooled(m.IN, m.AT);
      for (const each of room.seats) each.ready = false;
      return push(room);
    case "choose":
    case "settle": {
      const side = sideOf(seat);
      if (!duel || side === undefined) return;
      if (m.t === "choose") rules.choose(duel, side, m.entry, Date.now());
      else {
        rules.settle(duel, side, m.again, Date.now());
        ended(room, duel);
      }
      return push(room);
    }
    case "rename":
      if (!host) return;
      room.name = nameOf(m.name, seat.player);
      for (const each of room.seats) moved(each.player.id);
      return push(room);
    case "host":
    case "kick": {
      const target = room.seats.find((each) => each.player.id === m.player);
      const staff = room.bracket?.staff ?? [];
      const removes =
        m.t === "kick" &&
        staff.includes(seat.player.id) &&
        target?.watching &&
        !staff.includes(m.player);
      if (!(host || removes) || !target || target === seat) return;
      if (m.t === "host") {
        room.host = m.player;
        return push(room);
      }
      if (sideOf(target) !== undefined) return; // it would lose them the match
      room.banned.add(m.player);
      room.invited.clear(); // some may be theirs
      log.info("room.kick", { room: room.id, player: seat.player.id, target: m.player });
      if (target.peer) fail(target.peer, "kicked");
      return leave(target);
    }
  }
}

export function open(peer: Peer) {
  sessions.set(peer, { nonce: greet(peer), turn: serial() });
}

export function message(peer: Peer, raw: string) {
  const session = sessions.get(peer);
  session
    ?.turn(() => {
      const m = heard(peer, Message, raw, MAX_MESSAGE);
      if (!m) return;
      if (m.t === "auth") return auth(peer, session, m);
      // a watching browser never signs in and can only say who it follows
      const { who } = session;
      if (m.t === "watch" && !who) return watch(peer, m);
      const watcher = watching.get(peer);
      if (watcher) return m.t === "follow" ? follow(watcher, m) : undefined;
      if (!who) return fail(peer, "auth");
      if (m.t === "create") return create(peer, who, m);
      if (m.t === "join") return join(peer, who, m);
      const seat = seated.get(who.player.id);
      if (seat?.peer === peer) act(seat, m);
    })
    .catch(failed(peer));
}

// a dropped connection keeps its seat for `AWAY` so the game can reconnect
export function closed(peer: Peer) {
  const session = sessions.get(peer);
  session
    ?.turn(() => {
      sessions.delete(peer);
      unwatch(peer);
      const seat = session.who && seated.get(session.who.player.id);
      if (!seat || seat.peer !== peer) return;
      seat.peer = undefined;
      expect(seat);
      push(seat.room);
    })
    .catch(failed());
}

export const gauges = () => ({
  rooms: rooms.size,
  seated: seated.size,
  watching: watching.size,
});

export const roomOf = (player: string) => seated.get(player)?.room;

export const openRooms = (): RoomSummary[] =>
  [...rooms.values()].map(summary).sort((a, b) => b.players - a.players);

// the tournament's match a closed room was for
async function pastBracket(id: string): Promise<DuelBracket | undefined> {
  const { tournaments, tournament_matches: matches } = t;
  const [row] = await db
    .select({
      tournament: tournaments.id,
      name: tournaments.name,
      round: matches.round,
      slot: matches.slot,
      of: tournaments.size,
    })
    .from(matches)
    .innerJoin(tournaments, eq(tournaments.id, matches.tournament))
    .where(eq(matches.room, id));
  if (!row) return undefined;
  const { of, ...match } = row;
  const third = match.round === Math.log2(of) && match.slot === 1 ? true : undefined;
  return { ...match, third, size: sizeOf({ size: of }, { round: match.round, third }) };
}

export async function roomPage(id: string): Promise<RoomPage | undefined> {
  const room = rooms.get(id);
  const [kept, bracket] = await Promise.all([
    matchesOf(id),
    room ? bracketOf(room) : pastBracket(id),
  ]);
  const name = room?.name ?? kept.name;
  if (name === undefined) return undefined;
  return {
    id,
    name,
    open: room ? summary(room) : null,
    room: room && !room.password ? view(room) : null,
    matches: kept.matches,
    standings: kept.standings,
    bracket,
  };
}

// a deploy hands the rooms to the next process (server/handover.ts): each seat is away until its game reconnects, a
// match goes on with the frames it had, and browsers watch again on their own
type KeptSeat = Omit<Seat, "room" | "peer" | "away" | "quiet" | "key"> & { key: string };
type KeptRoom = Omit<
  Room,
  | "seats"
  | "banned"
  | "invited"
  | "results"
  | "streams"
  | "watchers"
  | "limit"
  | "pushing"
  | "listed"
  | "clock"
  | "armed"
> & {
  seats: KeptSeat[];
  banned: string[];
  invited: string[];
  results: (Omit<Room["results"][number], "key"> & { key: string })[];
  streams: [string, Stream][];
};

export const keptRooms = (): KeptRoom[] =>
  [...rooms.values()].map(
    ({
      seats,
      banned,
      invited,
      results,
      streams,
      watchers,
      limit,
      pushing,
      listed,
      clock,
      armed,
      ...kept
    }) => ({
      ...kept,
      seats: seats.map(({ room, peer, away, quiet, key, ...seat }) => ({
        ...seat,
        key: Buffer.from(key).toString("hex"),
      })),
      banned: [...banned],
      invited: [...invited],
      results: results.map(({ key, ...result }) => ({
        ...result,
        key: Buffer.from(key).toString("hex"),
      })),
      streams: [...streams],
    }),
  );

const handed = (await takeOver<KeptRoom[]>("rooms")) ?? [];
for (const { seats, banned, invited, results, streams, ...kept } of handed) {
  const room: Room = {
    ...kept,
    seats: [],
    banned: new Set(banned),
    invited: new Set(invited),
    results: results.map(({ key, ...result }) => ({ ...result, key: Buffer.from(key, "hex") })),
    streams: new Map(streams),
    watchers: new Set(),
    listed: "",
  };
  for (const { key, ...was } of seats) {
    const seat: Seat = { ...was, key: Buffer.from(key, "hex"), room };
    expect(seat);
    listen(seat);
    room.seats.push(seat);
    seated.set(seat.player.id, seat);
  }
  if (room.playing) limit(room);
  if (room.duel) {
    // its players couldn't do anything meanwhile
    const soonest = Date.now() + BACK;
    if (room.duel.deadline !== null) room.duel.deadline = Math.max(room.duel.deadline, soonest);
    if (room.bracket) room.bracket.until = Math.max(room.bracket.until, soonest);
    stage(room, room.duel);
    wind(room, room.duel);
  }
  rooms.set(room.id, room);
}
