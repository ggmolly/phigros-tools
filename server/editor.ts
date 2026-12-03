import { randomInt } from "node:crypto";
import type { Peer } from "crossws";
import * as v from "valibot";
import {
  AWAY,
  BUDGET,
  BURST,
  type Desk,
  type DeskSeat,
  DOMAIN,
  MAX_AUDIO,
  MAX_MESSAGE,
  PART,
  PIN_LIFE,
  PIN_TRIES,
  TAGS,
} from "../src/editor-pair";
import { socketPlayer } from "./auth";
import { addressOf, countryOf } from "./client";
import { deviceName } from "./devices";
import { log } from "./log";
import { serial } from "./serial";
import {
  Auth,
  count,
  fail,
  failed,
  greet,
  heard,
  hex,
  limiter,
  MINUTE,
  send,
  text,
} from "./socket";

/*
 * The chart editor's link. The game (Phigros++) and the editor windows of a browser, all of one profile, keep a
 * WebSocket open each (routes/api/editor.ts) and talk in JSON objects named by `t`, plus binary frames for the song's
 * audio. The server greets with a nonce ({ t: "hello", nonce }) that each signs with its device's key ({ t: "auth",
 * key, sig }, both hex) after `DOMAIN`, the cookie is never read, and answers { t: "welcome", player }. The game then
 * takes its seat ({ t: "game" }), a window takes its own ({ t: "window", id }, 16 hex characters the browser keeps for
 * the tab, so that it finds its seat again). A profile has one game, whose newer device replaces the older ({ t:
 * "error", code: "elsewhere" } to it, and its pair ends), and up to WINDOWS windows, each told apart by a letter. A
 * refusal is { t: "error", code }, as src/editor-pair.ts lists them.
 *
 * Every change of who is there goes to all of the profile's sockets whole ({ t: "desk", desk }, src/editor-pair.ts):
 * the game, the windows with their name (as the Devices page names them), address and country, whether they're on the
 * game's network, the window asked to type a PIN, the one paired and `linked`. A window or the game closing leaves the
 * desk at once, unless it is one of a pair: those two are kept for AWAY.
 *
 * The game pairs with a window ({ t: "pair", window: letter }, a few times a minute): the server draws a PIN, tells
 * the game ({ t: "pin", pin }) and only the window asked takes it back ({ t: "pin", pin }) within PIN_LIFE and
 * PIN_TRIES tries ({ t: "error" } `pin`, `tries`, `expired`). Asking again replaces the request and the pair. Either
 * end ends the pair ({ t: "unpair" }), which also takes back a request. A server restart forgets all of it.
 *
 * Once paired and `linked` (non zero, both ends connected), the server relays what an end says to the other without
 * reading it, checking only the fields named here. A message from anyone else, or while not linked, is dropped. A
 * message is at most MAX_MESSAGE characters.
 *   have { id, name, edited, count, n, dirty, ahead }: what each end holds of the project (two strings, then numbers
 *     but `dirty`, a boolean: `ahead` counts its edits the other never got). Both ends say it again after each link,
 *     and none may send `ops` or `snap` before.
 *   ops { i, ops: [] }, snap { i, id, first, last, ops: [] }: edits and parts of a project, `i` is the sender's
 *     own count. The server stamps `n` (never less than the clock, always growing: nothing is stored) on what it relays
 *     and sends the sender { t: "ack", i, n }, which is never sent for what wasn't relayed.
 *   keep { keep: "game" | "window" }: which end's version of the project is kept.
 *   transport { v, playing, at, time, rate, sound, test }, clock { v, at, time }, ping { time }, pong { time, now }:
 *     the playback and the clocks, numbers but `playing` and `test` (booleans) and `sound` (a string).
 *  *   want { hash, from }: the audio file the end asks for from byte `from` (at most MAX_AUDIO), none { hash }: its holder
 *     lacks it. A want allows the other end BURST binary frames, each at most PART bytes: another follows once those
 *     came. Frames past that are dropped, they can only be what was sent before the link changed.
 * Too many messages (MESSAGES a minute) close a socket with 1008, since a message is never dropped silently: the ends
 * would not agree on what was said. They connect again and say `have`. Past BUDGET relayed in an hour, the pair ends
 * ({ t: "error", code: "budget" } to both) and none is made until the hour is over.
 * A pair whose end dropped is `linked` 0, and `linked` is a new number when it connects again, within AWAY. Others
 * coming and going leave it as it is.
 *
 * What the editor keeps lives in memory and goes nowhere else: the server only knows who is there and how many bytes
 * went through.
 */

const MAX_DESKS = 2000;
const MESSAGES = 3000; // a socket's messages a minute
const HOUR = 3_600_000;
/** How many times a minute a player may ask for each of these. */
const LIMITS = { pair: 6, want: 120 };

type Timer = ReturnType<typeof setTimeout>;

/** A game or window connected, or kept while its pair is away. */
interface Seat {
  table: Table;
  /** A window's letter, "game" for the game. */
  tag: string;
  /** None while its connection is down, `away` then ends the pair. */
  peer?: Peer;
  away?: Timer;
  /** The key that signed (hex), as what tells a game's other device from it. */
  device: string;
  name: string;
  ip: string;
  country: string | null;
  /** Whether it said what it holds since the pair was last linked. */
  said: boolean;
}

interface Window extends Seat {
  /** What the browser calls the tab, to find its seat again. */
  id: string;
}

/** What a profile has open. */
interface Table {
  player: string;
  game?: Seat;
  windows: Map<string, Window>;
  /** The window asked to type the PIN, and the tries it has left. */
  asked?: { window: Window; pin: string; tries: number; timer: Timer };
  paired?: Window;
  since: number;
  linked: number;
  /** The last stamp given to what an end sent. */
  seq: number;
  /** The end that asked for audio, and the bytes the other may still send it. */
  wanted?: Seat;
  owed: number;
  /** What was relayed this hour. */
  bytes: number;
}

interface Who {
  player: string;
  device: string;
  name?: string;
}

interface Session {
  nonce: string;
  who?: Who;
  seat?: Seat;
  minute: number;
  messages: number;
  /** What the socket said runs in the order it said it. */
  turn: ReturnType<typeof serial>;
}

const tables = new Map<string, Table>(); // by player id
const sessions = new Map<Peer, Session>();
const limited = limiter(LIMITS);

const Message = v.variant("t", [
  Auth,
  v.object({ t: v.literal("game") }),
  v.object({ t: v.literal("window"), id: hex(8) }),
  v.object({ t: v.literal("pair"), window: v.picklist([...TAGS]) }),
  v.object({ t: v.literal("pin"), pin: v.pipe(v.string(), v.regex(/^\d{4}$/)) }),
  v.object({ t: v.literal("unpair") }),
  v.object({
    t: v.literal("have"),
    id: text(64),
    name: text(256),
    edited: v.number(),
    count: count(1_000_000),
    n: v.number(),
    dirty: v.boolean(),
    ahead: count(1_000_000),
  }),
  v.object({ t: v.literal("keep"), keep: v.picklist(["game", "window"]) }),
  v.object({ t: v.literal("ops"), i: count(2 ** 32), ops: v.array(v.unknown()) }),
  v.object({
    t: v.literal("snap"),
    i: count(2 ** 32),
    id: text(64),
    first: v.boolean(),
    last: v.boolean(),
    ops: v.array(v.unknown()),
  }),
  v.object({
    t: v.literal("transport"),
    v: v.number(),
    playing: v.boolean(),
    at: v.number(),
    time: v.number(),
    rate: v.number(),
    sound: text(16),
    test: v.boolean(),
  }),
  v.object({ t: v.literal("clock"), v: v.number(), at: v.number(), time: v.number() }),
  v.object({ t: v.literal("ping"), time: v.number() }),
  v.object({ t: v.literal("pong"), time: v.number(), now: v.number() }),
  v.object({ t: v.literal("want"), hash: text(128), from: count(MAX_AUDIO) }),
  v.object({ t: v.literal("none"), hash: text(128) }),
]);
type Message = v.InferOutput<typeof Message>;

// the first 64 bits of an IPv6 address, the address itself otherwise
function network(ip: string) {
  if (!ip.includes(":")) return ip;
  const [head = "", tail = ""] = ip.split("::");
  const [start = [], end = []] = [head, tail].map((groups) => groups.split(":").filter(Boolean));
  const zeros = ip.includes("::") ? Array(8 - start.length - end.length).fill("0") : [];
  return [...start, ...zeros, ...end]
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16))
    .join(":");
}

const shown = ({ name, ip, country }: Seat): DeskSeat => ({ name, ip, country });

function view(table: Table, you: string): Desk {
  const { game, asked, paired } = table;
  return {
    you,
    game: game ? shown(game) : null,
    windows: [...table.windows.values()]
      .sort((a, b) => a.tag.localeCompare(b.tag))
      .map((window) => ({
        ...shown(window),
        tag: window.tag,
        near: game !== undefined && window.ip !== "" && network(window.ip) === network(game.ip),
      })),
    asked: asked ? { window: asked.window.tag, tries: asked.tries } : null,
    paired: paired?.tag ?? null,
    linked: table.linked,
  };
}

const seats = (table: Table): Seat[] => [
  ...(table.game ? [table.game] : []),
  ...table.windows.values(),
];

function push(table: Table) {
  for (const seat of seats(table)) send(seat.peer, { t: "desk", desk: view(table, seat.tag) });
}

// the end of the pair a seat is paired with
const other = ({ game, paired }: Table, seat: Seat) =>
  seat === game ? paired : seat === paired ? game : undefined;

// a profile with nothing open is forgotten, once what it relayed this hour is
function retire(table: Table) {
  if (!table.game && !table.windows.size && !table.bytes) tables.delete(table.player);
}

function settle(table: Table) {
  push(table);
  retire(table);
}

function cancel(table: Table) {
  clearTimeout(table.asked?.timer);
  table.asked = undefined;
}

// a seat leaves the desk
function drop(table: Table, seat: Seat) {
  if (seat === table.game || seat === table.asked?.window) cancel(table);
  if (seat === table.game) table.game = undefined;
  else table.windows.delete(seat.tag);
}

// the pair is over: an end whose connection is down leaves with it
function endPair(table: Table, why: string) {
  const { paired } = table;
  if (!paired) return;
  log.info("editor.unpair", {
    player: table.player,
    why,
    seconds: Math.round((Date.now() - table.since) / 1000),
    bytes: table.bytes,
  });
  table.paired = table.wanted = undefined;
  table.linked = table.owed = 0;
  for (const seat of [table.game!, paired]) {
    clearTimeout(seat.away);
    seat.away = undefined;
    if (!seat.peer) drop(table, seat);
  }
}

// both ends of the pair are connected: what each holds is said again
function link(table: Table) {
  const { game, paired } = table;
  if (game?.peer && paired?.peer) {
    table.linked = Date.now();
    table.wanted = undefined;
    table.owed = 0;
    game.said = paired.said = false;
  }
  push(table);
}

const tell = (seat: Seat | undefined, code: string) => seat?.peer && fail(seat.peer, code);

function expire(table: Table) {
  tell(table.game, "expired");
  tell(table.asked?.window, "expired");
  cancel(table);
  push(table);
}

// a socket that went too far is closed
function refuse(peer: Peer, session: Session, kind: string) {
  log.warn("editor.limited", { player: session.who?.player, kind });
  peer.close(1008, "Slow down");
}

async function auth(peer: Peer, session: Session, m: Extract<Message, { t: "auth" }>) {
  if (session.who) return;
  const found = await socketPlayer(DOMAIN, session.nonce, m);
  if (typeof found === "string") {
    log.warn("editor.auth.refused", { code: found });
    return fail(peer, found);
  }
  session.who = {
    player: found.player.id,
    device: Buffer.from(found.device).toString("hex"),
    name: await deviceName(found.device),
  };
  send(peer, { t: "welcome", player: found.player });
}

// who a socket is, as the desk shows it
const identity = (peer: Peer, { device, name }: Who, fallback: string) => ({
  peer,
  device,
  name: name ?? fallback,
  ip: addressOf(peer.request) || peer.remoteAddress || "",
  country: countryOf(peer.request),
});

// the socket that held a seat is told so and forgotten
function displace(seat: Seat) {
  clearTimeout(seat.away);
  seat.away = undefined;
  if (seat.peer) fail(seat.peer, "elsewhere");
  seat.peer = undefined;
}

// only an end of the pair coming back links it again
function sit(session: Session, seat: Seat, kind: string) {
  const { table } = seat;
  session.seat = seat;
  log.info("editor.open", { player: table.player, kind });
  if (other(table, seat)) link(table);
  else push(table);
}

function sitGame(peer: Peer, session: Session, who: Who) {
  const table = tables.get(who.player) ?? newTable(who.player);
  if (!table) return fail(peer, "full");
  const old = table.game;
  if (old) displace(old);
  const now = identity(peer, who, "Phigros++");
  // the same device is back, another one replaces it and ends its pair
  if (old?.device === who.device) Object.assign(old, now);
  else {
    cancel(table);
    endPair(table, "elsewhere");
    table.game = { table, tag: "game", said: false, ...now };
  }
  sit(session, table.game!, "game");
}

function sitWindow(peer: Peer, session: Session, who: Who, id: string) {
  const table = tables.get(who.player) ?? newTable(who.player);
  if (!table) return fail(peer, "full");
  const old = [...table.windows.values()].find((window) => window.id === id);
  const tag = old?.tag ?? [...TAGS].find((letter) => !table.windows.has(letter));
  if (!tag) return fail(peer, "full");
  if (old && old.device !== who.device) return fail(peer, "auth");
  if (old) displace(old);
  const now = identity(peer, who, "Browser");
  const window = old ? Object.assign(old, now) : { table, tag, id, said: false, ...now };
  table.windows.set(tag, window);
  sit(session, window, "window");
}

function newTable(player: string): Table | undefined {
  if (tables.size >= MAX_DESKS) return;
  const table: Table = {
    player,
    windows: new Map(),
    since: 0,
    linked: 0,
    seq: 0,
    owed: 0,
    bytes: 0,
  };
  tables.set(player, table);
  return table;
}

function pair(peer: Peer, seat: Seat, tag: string) {
  const { table } = seat;
  const window = table.windows.get(tag);
  if (seat !== table.game || !window?.peer) return;
  if (table.bytes > BUDGET) return fail(peer, "budget");
  if (limited(table.player, "pair")) {
    log.warn("editor.limited", { player: table.player, kind: "pair" });
    return fail(peer, "slow");
  }
  endPair(table, "replaced");
  cancel(table);
  const pin = String(randomInt(10_000)).padStart(4, "0");
  table.asked = { window, pin, tries: PIN_TRIES, timer: setTimeout(() => expire(table), PIN_LIFE) };
  log.info("editor.pair.ask", { player: table.player });
  send(peer, { t: "pin", pin });
  push(table);
}

function typed(peer: Peer, seat: Seat, pin: string) {
  const { table } = seat;
  const { asked } = table;
  if (!asked || asked.window !== seat) return;
  if (pin === asked.pin) {
    cancel(table);
    table.paired = asked.window;
    table.since = Date.now();
    log.info("editor.pair.ok", { player: table.player });
    return link(table);
  }
  asked.tries -= 1;
  log.warn("editor.pair.wrong", { player: table.player, tries: asked.tries });
  if (asked.tries) fail(peer, "pin");
  else {
    tell(table.game, "tries");
    tell(seat, "tries");
    cancel(table);
  }
  push(table);
}

// what an end says goes to the other as it is, within what the profile may relay an hour
function relay(seat: Seat, data: string | Uint8Array) {
  const { table } = seat;
  const to = other(table, seat)?.peer;
  if (!table.linked || !to) return false;
  table.bytes += data.length;
  if (table.bytes <= BUDGET) {
    to.send(data);
    return true;
  }
  log.warn("editor.limited", { player: table.player, kind: "budget" });
  tell(table.game, "budget");
  tell(table.paired, "budget");
  endPair(table, "budget");
  settle(table);
  return false;
}

function act(peer: Peer, seat: Seat, m: Exclude<Message, { t: "auth" | "game" | "window" }>) {
  const { table } = seat;
  switch (m.t) {
    case "pair":
      return pair(peer, seat, m.window);
    case "pin":
      return typed(peer, seat, m.pin);
    case "unpair":
      if (other(table, seat)) endPair(table, "unpair");
      else if (seat === table.game || seat === table.asked?.window) cancel(table);
      else return;
      return settle(table);
    case "ops":
    case "snap": {
      if (!seat.said || !table.linked) return;
      const n = Math.max(table.seq + 1, Date.now());
      if (!relay(seat, JSON.stringify({ ...m, n }))) return;
      table.seq = n;
      return send(peer, { t: "ack", i: m.i, n });
    }
    case "want":
      if (!table.linked) return;
      if (limited(table.player, "want")) {
        log.warn("editor.limited", { player: table.player, kind: "want" });
        return fail(peer, "slow");
      }
      table.wanted = seat;
      table.owed = BURST * PART;
      break;
    case "have":
      if (!table.linked) return;
      seat.said = true;
  }
  relay(seat, JSON.stringify(m));
}

// a part of the audio goes to the end that asked for it, as much as it asked
function part(peer: Peer, seat: Seat | undefined, bytes: Uint8Array) {
  if (seat?.peer !== peer) return;
  const { table } = seat;
  if (!table.wanted || other(table, seat) !== table.wanted) return;
  if (bytes.length > Math.min(PART, table.owed)) return;
  table.owed -= bytes.length;
  relay(seat, bytes);
}

export function open(peer: Peer) {
  sessions.set(peer, { nonce: greet(peer), minute: Date.now(), messages: 0, turn: serial() });
}

/** What a socket sent: a JSON message, or the bytes of a binary frame. */
export function message(peer: Peer, raw: string | Uint8Array) {
  const session = sessions.get(peer);
  session
    ?.turn(() => {
      const now = Date.now();
      if (now - session.minute >= MINUTE) Object.assign(session, { minute: now, messages: 0 });
      session.messages += 1;
      if (session.messages > MESSAGES) return refuse(peer, session, "messages");
      const m = typeof raw === "string" ? heard(peer, Message, raw, MAX_MESSAGE) : raw;
      if (!m) return;
      if (m instanceof Uint8Array) return part(peer, session.seat, m);
      if (m.t === "auth") return auth(peer, session, m);
      const { who, seat } = session;
      if (!who) return fail(peer, "auth");
      if (!seat && m.t === "game") return sitGame(peer, session, who);
      if (!seat && m.t === "window") return sitWindow(peer, session, who, m.id);
      if (seat?.peer !== peer || m.t === "game" || m.t === "window") return;
      act(peer, seat, m);
    })
    .catch(failed(peer));
}

// a dropped connection keeps its seat when it is one of a pair: the other end waits for it
export function closed(peer: Peer) {
  const session = sessions.get(peer);
  session
    ?.turn(() => {
      sessions.delete(peer);
      const { seat } = session;
      if (seat?.peer !== peer) return;
      const { table } = seat;
      seat.peer = undefined;
      if (!other(table, seat)) {
        drop(table, seat);
        return settle(table);
      }
      table.linked = 0;
      seat.away = setTimeout(() => {
        endPair(table, "away");
        settle(table);
      }, AWAY);
      push(table);
    })
    .catch(failed());
}

setInterval(() => {
  for (const table of tables.values()) {
    table.bytes = 0;
    retire(table);
  }
}, HOUR).unref();

/** How many profiles have the editor open, how many are paired and sockets connected, for /admin. */
export const gauges = () => ({
  desks: tables.size,
  paired: [...tables.values()].filter((table) => table.paired).length,
  sockets: sessions.size,
});
