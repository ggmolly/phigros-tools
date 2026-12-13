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
import { topics } from "../src/topics";
import { socketPlayer } from "./auth";
import { HOUR } from "./cache";
import { countryOf, peerAddress } from "./client";
import { deviceName } from "./devices";
import { takeOver } from "./handover";
import { log } from "./log";
import { announce } from "./queue";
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

// wire protocol: see the wiki's Editor.md, the desk and error codes are in src/editor-pair.ts
// the relay only checks the fields of `Message` and keeps nothing in storage: a deploy hands who sits where to the
// next process for a minute (server/handover.ts), never what was said

const MAX_DESKS = 2000;
const MESSAGES = 3000; // per minute, then the socket is closed
// per minute
const LIMITS = { pair: 6, want: 120 };

type Timer = ReturnType<typeof setTimeout>;

interface Seat {
  table: Table;
  tag: string;
  // undefined while the connection is down, then `away` ends the pair
  peer?: Peer;
  away?: Timer;
  // the signing key in hex, tells a game's devices apart
  device: string;
  name: string;
  ip: string;
  country: string | null;
  // sent `have` since the last link: `ops` and `snap` wait for it
  said: boolean;
}

interface Window extends Seat {
  id: string;
}

interface Table {
  player: string;
  game?: Seat;
  windows: Map<string, Window>;
  asked?: { window: Window; pin: string; tries: number; timer: Timer };
  paired?: Window;
  since: number;
  linked: number;
  seq: number;
  // `owed` is how many audio bytes the other end may still send to `wanted`
  wanted?: Seat;
  owed: number;
  // relayed this hour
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
    // the version of the project's format, absent from games before the second
    v: v.optional(count(1000)),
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

// the /64 prefix of an IPv6 address, an IPv4 address as is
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

const other = ({ game, paired }: Table, seat: Seat) =>
  seat === game ? paired : seat === paired ? game : undefined;

// kept until its hourly byte count resets, so closing everything can't skip `BUDGET`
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

function drop(table: Table, seat: Seat) {
  if (seat === table.game || seat === table.asked?.window) cancel(table);
  if (seat === table.game) table.game = undefined;
  else table.windows.delete(seat.tag);
}

// an end whose connection is down leaves with the pair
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
  void announce(topics.adminState);
  table.linked = table.owed = 0;
  for (const seat of [table.game!, paired]) {
    clearTimeout(seat.away);
    seat.away = undefined;
    if (!seat.peer) drop(table, seat);
  }
}

// a new link makes both ends say `have` again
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

// closed rather than dropping messages silently, so the ends never disagree on what was said
function refuse(peer: Peer, session: Session, kind: string) {
  log.warn("editor.limited", { player: session.who?.player, kind });
  peer.close(1008, "Slow down");
}

async function auth(peer: Peer, session: Session, m: Extract<Message, { t: "auth" }>) {
  if (session.who) return;
  const found = await socketPlayer(peer, "editor", DOMAIN, session.nonce, m);
  if (!found) return;
  session.who = {
    player: found.player.id,
    device: Buffer.from(found.device).toString("hex"),
    name: await deviceName(found.device),
  };
  send(peer, { t: "welcome", player: found.player });
}

const identity = (peer: Peer, { device, name }: Who, fallback: string) => ({
  peer,
  device,
  name: name ?? fallback,
  ip: peerAddress(peer),
  country: countryOf(peer.request),
});

function displace(seat: Seat) {
  clearTimeout(seat.away);
  seat.away = undefined;
  if (seat.peer) fail(seat.peer, "elsewhere");
  seat.peer = undefined;
}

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
  // the same device takes its seat back, another one replaces it and ends the pair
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
    void announce(topics.adminState);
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
      // nothing is stored, so `n` follows the clock but always grows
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

// audio frames past what was asked can only be from before the link changed, so they're dropped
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

// an end of the pair keeps its seat for `AWAY`, the others leave at once
function gone(seat: Seat) {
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
}

export function closed(peer: Peer) {
  const session = sessions.get(peer);
  session
    ?.turn(() => {
      sessions.delete(peer);
      if (session.seat?.peer === peer) gone(session.seat);
    })
    .catch(failed());
}

setInterval(() => {
  for (const table of tables.values()) {
    table.bytes = 0;
    retire(table);
  }
}, HOUR).unref();

export const gauges = () => ({
  paired: [...tables.values()].filter((table) => table.paired).length,
});

// each seat comes back to the next process as if its connection dropped: a pair waits `AWAY` for both ends, a PIN
// being asked is taken back
type KeptSeat = Omit<Seat, "table" | "peer" | "away">;
type KeptTable = Omit<Table, "game" | "windows" | "asked" | "paired" | "wanted" | "linked"> & {
  game?: KeptSeat;
  windows: (KeptSeat & { id: string })[];
  paired?: string;
  wanted?: string;
};

const kept = ({ table, peer, away, ...seat }: Seat): KeptSeat => seat;

export const keptDesks = (): KeptTable[] =>
  [...tables.values()].map(({ game, windows, asked, paired, wanted, linked, ...table }) => ({
    ...table,
    game: game && kept(game),
    windows: [...windows.values()].map((window) => ({ ...kept(window), id: window.id })),
    paired: paired?.tag,
    wanted: wanted?.tag,
  }));

const handed = (await takeOver<KeptTable[]>("editor")) ?? [];
for (const { game, windows, paired, wanted, ...was } of handed) {
  const table: Table = { ...was, windows: new Map(), linked: 0 };
  if (game) table.game = { ...game, table };
  for (const window of windows) table.windows.set(window.tag, { ...window, table });
  table.paired = paired === undefined ? undefined : table.windows.get(paired);
  table.wanted = seats(table).find((seat) => seat.tag === wanted);
  tables.set(table.player, table);
  for (const seat of seats(table)) gone(seat);
}
