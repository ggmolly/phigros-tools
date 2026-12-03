import { songHash } from "./editor/audio";
import { apply, CHILDREN, head, type Meta, type Op, type Project } from "./editor/project";
import { emptyProject } from "./editor/projects";
import { BURST, type Desk, DOMAIN, type EditorError, MAX_AUDIO, PART } from "./editor-pair";
import type { Signer } from "./phigrospp";
import type { Clock } from "./player/clock";

/*
 * The editor's end of its link with the game (server/editor.ts says the protocol). It keeps one socket open, pairs,
 * then keeps the open project, the playback and the song the same on both ends. It plays the window, or the game to
 * try it with two windows: Phigros++ ports it to Lua message for message.
 *
 * Edits: each end keeps `n`, the last stamp it saw, and `pending`, its own transactions the server didn't ack yet. An
 * edit is applied at once and sent; a remote one is applied, then the pending ones again over it, so both ends end up
 * as the server ordered them. After each link both ends say `have` and decide from the two the same way:
 * go on live, take a snapshot of the project from one end, or ask the window which project or version to keep
 * (`outcome`).
 */

export type Side = "game" | "window";

/** What an end holds of its open project, `id` "" for none. `ahead` counts its pending transactions. */
export interface Have {
  id: string;
  name: string;
  edited: number;
  count: number;
  n: number;
  dirty: boolean;
  ahead: number;
}

/** The whole playback: the song is at `at` seconds when the game's clock says `time` ms. `sound` is heard. */
export interface Transport {
  v: number;
  playing: boolean;
  at: number;
  time: number;
  rate: number;
  sound: Side;
  test: boolean;
}

/** What the player did: play or pause, seek, change the rate, hear the sound on this end, start or end a test. */
export interface Action {
  playing?: boolean;
  at?: number;
  rate?: number;
  hear?: true;
  test?: boolean;
}

/** What the link needs from the editor. */
export interface Host {
  /** The open project and its marks, none when none is open. */
  project(): { doc: Project; n: number; dirty: boolean; edited: number } | undefined;
  /** The open project's marks changed: they are saved with its document, never ahead of it. */
  mark(n: number, dirty: boolean): void;
  /** Applies the other end's ops (`session.remote`). */
  remote(ops: Op[]): void;
  /** Replaces the open project's document, outside the history. */
  load(doc: Project): void;
  /** Opens the project `id` from the store, or an empty one of that id with `n` 0, not dirty. */
  open(id: string): Promise<void>;
  /** Saves a copy of the open project as a new project, the open one stays. */
  fork(): Promise<void>;
  readAudio(hash: string): Promise<Uint8Array<ArrayBuffer> | undefined>;
  saveAudio(bytes: Uint8Array, audio: NonNullable<Meta["audio"]>): Promise<void>;
  /** Moved only through `transport` while linked. */
  clock: Pick<
    Clock,
    "now" | "seek" | "play" | "pause" | "setRate" | "setVolume" | "playing" | "rate"
  >;
}

export interface LinkState {
  /** The profile's game and windows, none while the socket is down. */
  desk?: Desk;
  /** This end is one of the pair. */
  paired: boolean;
  /**
   * idle: not linked. syncing: the ends compare what they hold. receiving: the project comes whole from the other end,
   * read only meanwhile. live: edits go both ways.
   */
  sync: "idle" | "syncing" | "receiving" | "live";
  /** Which project, or which version of it, the window keeps (`keep`). */
  question?: { what: "project" | "version"; game: Have; window: Have };
  /** The PIN the game shows. */
  pin?: string;
  error?: EditorError;
  /** `test`: the game plays the chart, the window follows with its controls off. */
  transport: Transport;
  /** The song coming from the other end. */
  audio?: { got: number; size: number; failed?: "none" | "hash" };
}

type Message =
  | { t: "hello"; nonce: string }
  | { t: "welcome" }
  | { t: "error"; code: EditorError }
  | { t: "desk"; desk: Desk }
  | { t: "pin"; pin: string }
  | ({ t: "have" } & Have)
  | { t: "keep"; keep: Side }
  | { t: "ack"; i: number; n: number }
  | { t: "ops"; n: number; ops: Op[] }
  | { t: "snap"; n: number; id: string; first: boolean; last: boolean; ops: Op[] }
  | ({ t: "transport" } & Transport)
  | { t: "clock"; v: number; at: number; time: number }
  | { t: "ping"; time: number }
  | { t: "pong"; time: number; now: number }
  | { t: "want"; hash: string; from: number }
  | { t: "none"; hash: string };

/** The JSON of the ops one message carries, an op longer than that goes alone (`MAX_MESSAGE`). */
const TEXT = 12_000;
const TICK = 250;
/** Pings at each link, then one every PING_EVERY ms, the offset taken from the fastest of the last SAMPLES. */
const PINGS = 5;
const PING_EVERY = 10_000;
const SAMPLES = 8;
/** Seconds a playing follower may be off before it seeks, and the sound's owner off what it said before it corrects. */
const JUMP = 0.25;
const DRIFT = 0.02;
/** The least ms between two playback states said, so a drag stays far under the relay's message limit. */
const SAY_EVERY = 100;
const FATAL: EditorError[] = ["auth", "no-profile", "full", "elsewhere"];

/** What happens to the project once both ends said `have`, the same on both. */
type Outcome =
  | { do: "live" }
  | { do: "open"; by: Side }
  | { do: "ask"; what: "project" | "version" }
  | { do: "snap"; from: Side };

export function outcome(game: Have, window: Have): Outcome {
  if (!game.id && !window.id) return { do: "live" };
  if (!game.id || !window.id) return { do: "open", by: game.id ? "window" : "game" };
  if (game.id !== window.id) return { do: "ask", what: "project" };
  // cold: changes made unpaired or before a reload, whose transactions are gone
  const cold = (have: Have) => have.dirty && !have.ahead;
  if (game.n === window.n) {
    if (!cold(game) && !cold(window)) return { do: "live" };
    if (cold(game) && !window.dirty) return { do: "snap", from: "game" };
    if (cold(window) && !game.dirty) return { do: "snap", from: "window" };
  } else {
    const [high, low]: [Side, Have] = game.n > window.n ? ["game", window] : ["window", game];
    if (!cold(low)) return { do: "snap", from: high };
  }
  return { do: "ask", what: "version" };
}

/** Ops in messages of at most TEXT characters of JSON, each valid alone. */
function cut(ops: Op[]): Op[][] {
  const parts: Op[][] = [[]];
  let size = 0;
  for (const op of ops) {
    const length = JSON.stringify(op).length + 1;
    if (size + length > TEXT && parts.at(-1)!.length) {
      parts.push([]);
      size = 0;
    }
    parts.at(-1)!.push(op);
    size += length;
  }
  return parts;
}

/** The whole project as ops that build it from `blank`. */
function snapshot(doc: Project): Op[] {
  const root = Object.entries(doc).filter(([k]) => !["v", "id", "bpm", "lines"].includes(k));
  return [
    ...root.map(([k, v]): Op => ({ op: "set", id: "root", k, v })),
    ...doc.bpm.map((v): Op => ({ op: "put", list: "bpm", v })),
    ...doc.lines.flatMap((line): Op[] => [
      { op: "put", list: "lines", v: head(line) },
      ...CHILDREN.flatMap((list) =>
        line[list].map((v): Op => ({ op: "put", list, in: line.id, v })),
      ),
    ]),
  ];
}

// the tab's own id, kept across reloads so that it finds its seat again. it is only stored while the page unloads, so
// a duplicated tab, which copies the storage of a live one, makes its own
let tabId: string | undefined;
function windowId() {
  if (!tabId) {
    tabId =
      sessionStorage.getItem("editor-window") ?? crypto.getRandomValues(new Uint8Array(8)).toHex();
    sessionStorage.removeItem("editor-window");
    addEventListener("pagehide", () => sessionStorage.setItem("editor-window", tabId!));
  }
  return tabId;
}

const address = () => `${location.origin.replace(/^http/, "ws")}/api/editor`;

/**
 * Links this editor with the game, or with a window `as` the game, until `close`. Without a signer it never connects
 * and only moves the clock, so the editor has one way to play whether it can pair or not.
 */
export function link(signer: Signer | undefined, host: Host, as: Side = "window") {
  let ws: WebSocket | undefined;
  let closed = false;
  let retries = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let desk: Desk | undefined;
  let paired = false;
  let linked = 0;
  let sync: LinkState["sync"] = "idle";
  let error: EditorError | undefined;
  let pin: string | undefined;

  let sent = 0;
  let pending: { i: number; ops: Op[] }[] = [];
  let lastSnap = 0;
  let mine: Have | undefined;
  let theirs: Have | undefined;
  let asking: "project" | "version" | undefined;
  let aside: Project | undefined;

  let transport: Transport = {
    v: 0,
    playing: false,
    at: 0,
    time: 0,
    rate: 1,
    sound: "game",
    test: false,
  };
  let offset = 0;
  let samples: { rtt: number; offset: number }[] = [];
  let pings = 0;
  let pinged = 0;
  let told = false;

  let known: string | undefined;
  let song:
    | (NonNullable<Meta["audio"]> & {
        bytes: Uint8Array<ArrayBuffer>;
        got: number;
        parts: number;
        asked: boolean;
        retried: boolean;
        failed?: "none" | "hash";
      })
    | undefined;
  let held: { hash: string; bytes: Uint8Array<ArrayBuffer> } | undefined;

  let state!: LinkState;
  const watchers = new Set<() => void>();
  const show = () => {
    state = {
      desk,
      paired,
      sync,
      question: asking && mine && theirs && { what: asking, ...sides(mine, theirs) },
      pin,
      error,
      transport,
      audio: song && { got: song.got, size: song.size, failed: song.failed },
    };
    for (const watcher of watchers) watcher();
  };

  // what the socket says runs in order, each message once the one before is done
  let turn: Promise<unknown> = Promise.resolve();
  const queue = (work: () => unknown) => {
    turn = turn
      .then(work)
      .catch((cause: unknown) => console.error("editor link", cause))
      .then(show);
  };

  const send = (m: object) => {
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  };
  const sides = (me: Have, other: Have) =>
    as === "game" ? { game: me, window: other } : { game: other, window: me };
  const gameNow = () => performance.now() + (as === "game" ? 0 : offset);

  function connect() {
    retry = undefined;
    const socket = new WebSocket(address());
    socket.binaryType = "arraybuffer";
    socket.onmessage = ({ data }) =>
      queue(() =>
        typeof data === "string" ? heard(JSON.parse(data)) : part(new Uint8Array(data)),
      );
    socket.onclose = () =>
      queue(() => {
        if (ws !== socket) return;
        ws = desk = undefined;
        linked = 0;
        down();
        if (!closed) retry = setTimeout(connect, Math.min(30_000, 1000 * 2 ** retries++));
      });
    ws = socket;
  }

  async function heard(m: Message) {
    switch (m.t) {
      case "hello": {
        const sig = await crypto.subtle.sign(
          "Ed25519",
          signer!.key,
          new TextEncoder().encode(DOMAIN + m.nonce),
        );
        return send({ t: "auth", key: signer!.public.toHex(), sig: new Uint8Array(sig).toHex() });
      }
      case "welcome":
        retries = 0;
        return send(as === "game" ? { t: "game" } : { t: "window", id: windowId() });
      case "error":
        error = m.code;
        if (FATAL.includes(m.code)) {
          closed = true;
          ws?.close();
        }
        return;
      case "desk":
        return seat(m.desk);
      case "pin":
        pin = m.pin;
        return;
      case "have": {
        const { t, ...have } = m;
        theirs = have;
        if (sync === "syncing") return decide();
        // the other end opened another project while live: this one follows it, then answers
        sync = "syncing";
        aside = undefined;
        if (have.id && have.id !== host.project()?.doc.id) await open(have.id);
        return say();
      }
      case "keep":
        return kept(m.keep);
      case "ack":
        if (pending[0]?.i === m.i) pending.shift();
        else if (m.i !== lastSnap) return;
        return mark(m.n);
      case "ops":
        if (sync !== "live") return;
        host.remote([...m.ops, ...own()]);
        mark(m.n);
        return wantSong();
      case "snap":
        // built aside and swapped at the last part: a drop never leaves half a project
        if (sync !== "receiving") return;
        if (m.first) aside = emptyProject(m.id);
        if (!aside) return;
        aside = apply(aside, m.ops).doc;
        if (!m.last) return;
        host.load(apply(aside, own()).doc);
        aside = undefined;
        mark(m.n);
        return live();
      case "transport": {
        const { t, ...next } = m;
        // the game wins a tie
        if (next.v < transport.v || (next.v === transport.v && as === "game")) return;
        transport = next;
        return follow();
      }
      case "clock":
        if (m.v !== transport.v) return;
        transport = { ...transport, at: m.at, time: m.time };
        return follow();
      case "ping":
        return send({ t: "pong", time: m.time, now: gameNow() });
      case "pong": {
        const now = performance.now();
        // the game's clock read halfway through the round trip
        samples = [...samples, { rtt: now - m.time, offset: m.now - (m.time + now) / 2 }].slice(
          -SAMPLES,
        );
        offset = samples.reduce((best, s) => (s.rtt < best.rtt ? s : best)).offset;
        if (told) return;
        told = true;
        // said again on the game's clock, now that the offset is known
        if (transport.playing) transport = { ...transport, at: host.clock.now(), time: gameNow() };
        return send({ t: "transport", ...transport });
      }
      case "want": {
        if (held?.hash !== m.hash) {
          const bytes = await host.readAudio(m.hash);
          held = bytes && { hash: m.hash, bytes };
        }
        if (!held) return send({ t: "none", hash: m.hash });
        const end = Math.min(held.bytes.length, m.from + BURST * PART);
        for (let from = m.from; from < end; from += PART)
          ws?.send(held.bytes.subarray(from, Math.min(from + PART, end)));
        return;
      }
      case "none":
        if (song?.hash !== m.hash) return;
        song.asked = false;
        song.failed = "none";
    }
  }

  // the desk says whether this end is paired and linked
  async function seat(next: Desk) {
    desk = next;
    paired = next.paired !== null && (as === "game" || next.paired === next.you);
    if (!paired) pending = [];
    if (!next.asked) pin = undefined;
    const now = paired ? next.linked : 0;
    if (now === linked) return;
    linked = now;
    if (!linked) return down();
    sync = "syncing";
    theirs = asking = aside = undefined;
    lastSnap = 0;
    samples = [];
    pings = as === "window" ? PINGS : 0;
    told = as === "game";
    if (song) song.asked = false;
    if (told) send({ t: "transport", ...transport });
    follow();
    return say();
  }

  function down() {
    sync = "idle";
    theirs = asking = aside = undefined;
    if (song) song.asked = false;
    host.clock.setVolume(1);
  }

  const own = () => pending.flatMap((p) => p.ops);
  const mark = (n: number) => {
    const p = host.project();
    const dirty = pending.length > 0;
    if (p && (p.n !== n || p.dirty !== dirty)) host.mark(n, dirty);
  };

  async function open(id: string) {
    await host.open(id);
    pending = [];
  }

  function say(): Promise<void> {
    const p = host.project();
    mine = p
      ? {
          id: p.doc.id,
          name: p.doc.meta.title.slice(0, 256),
          edited: p.edited,
          count: p.doc.lines.reduce((total, line) => total + line.notes.length, 0),
          n: p.n,
          dirty: p.dirty,
          ahead: pending.length,
        }
      : { id: "", name: "", edited: 0, count: 0, n: 0, dirty: false, ahead: 0 };
    send({ t: "have", ...mine });
    return decide();
  }

  async function decide(): Promise<void> {
    if (sync !== "syncing" || !mine || !theirs) return;
    const { game, window } = sides(mine, theirs);
    const o = outcome(game, window);
    asking = undefined;
    if (o.do === "open") {
      if (o.by !== as) return;
      await open(theirs.id);
      return say();
    }
    if (o.do === "ask") asking = o.what;
    else if (o.do === "snap" && o.from !== as) sync = "receiving";
    else {
      if (o.do === "snap") sendSnap();
      return live();
    }
  }

  // the window's answer, said by it or heard by the game
  async function kept(side: Side) {
    if (sync !== "syncing" || !asking || !theirs) return;
    const what = asking;
    asking = undefined;
    const lost = side !== as;
    if (what === "project") {
      if (!lost) return;
      await open(theirs.id);
      return say();
    }
    if (!lost) {
      sendSnap();
      return live();
    }
    await host.fork();
    pending = [];
    // its changes live on in the copy
    mark(host.project()!.n);
    sync = "receiving";
  }

  // its own pending ops are in the document it cuts
  function sendSnap() {
    const { doc } = host.project()!;
    pending = [];
    const parts = cut(snapshot(doc));
    parts.forEach((ops, k) => {
      lastSnap = ++sent;
      send({
        t: "snap",
        i: lastSnap,
        id: doc.id,
        first: k === 0,
        last: k === parts.length - 1,
        ops,
      });
    });
  }

  function live() {
    sync = "live";
    for (const p of pending) send({ t: "ops", ...p });
    return wantSong();
  }

  async function wantSong() {
    const audio = host.project()?.doc.meta.audio;
    if (!audio || audio.size > MAX_AUDIO) return;
    if (audio.hash !== known) {
      known = audio.hash;
      song = undefined;
      if (await host.readAudio(audio.hash)) return;
      const bytes = new Uint8Array(audio.size);
      song = { ...audio, bytes, got: 0, parts: 0, asked: false, retried: false };
    }
    if (song && !song.asked && !song.failed) ask();
  }

  const ask = () => {
    if (!song) return;
    song.asked = true;
    song.parts = 0;
    send({ t: "want", hash: song.hash, from: song.got });
  };

  // a part of the song, the next after what came, BURST of them after each `want`
  async function part(bytes: Uint8Array) {
    if (!song?.asked) return;
    if (song.got + bytes.length > song.size) {
      song.asked = false;
      song.failed = "hash";
      return;
    }
    song.bytes.set(bytes, song.got);
    song.got += bytes.length;
    song.parts += 1;
    if (song.got < song.size) {
      if (song.parts === BURST) ask();
      return;
    }
    song.asked = false;
    const { hash, size, type } = song;
    if ((await songHash(song.bytes)) === hash) {
      await host.saveAudio(song.bytes, { hash, size, type });
      song = undefined;
    } else if (song.retried) song.failed = "hash";
    else {
      song.retried = true;
      song.got = 0;
      ask();
    }
  }

  function follow() {
    const { clock } = host;
    if (clock.rate !== transport.rate) clock.setRate(transport.rate);
    if (transport.playing && !clock.playing) void clock.play();
    if (!transport.playing && clock.playing) clock.pause();
    const target = transport.playing
      ? transport.at + ((gameNow() - transport.time) / 1000) * transport.rate
      : transport.at;
    if (Math.abs(clock.now() - target) > (transport.playing ? JUMP : 0.001)) clock.seek(target);
    clock.setVolume(!linked || transport.sound === as ? 1 : 0);
  }

  function tick() {
    if (!linked) return;
    if (as === "window" && (pings > 0 || performance.now() - pinged >= PING_EVERY)) {
      pings = Math.max(0, pings - 1);
      pinged = performance.now();
      send({ t: "ping", time: pinged });
    }
    if (transport.sound !== as) return follow();
    if (!transport.playing) return;
    const said = transport.at + ((gameNow() - transport.time) / 1000) * transport.rate;
    const at = host.clock.now();
    if (Math.abs(at - said) <= DRIFT) return;
    transport = { ...transport, at, time: gameNow() };
    send({ t: "clock", v: transport.v, at, time: transport.time });
  }

  // a playhead being dragged is told SAY_EVERY ms apart at most, and always where it ended
  let spoke = 0;
  let speaking: ReturnType<typeof setTimeout> | undefined;
  function speak() {
    clearTimeout(speaking);
    const wait = spoke + SAY_EVERY - performance.now();
    if (wait > 0) {
      speaking = setTimeout(speak, wait);
      return;
    }
    spoke = performance.now();
    if (linked) send({ t: "transport", ...transport });
  }

  // a link closed at once (React's development double effects) never opens its socket
  if (signer) retry = setTimeout(connect);
  const beat = setInterval(tick, TICK);
  show();

  return {
    get state() {
      return state;
    },
    /** For useSyncExternalStore, with `state` as the snapshot. */
    subscribe(watcher: () => void) {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
    /** A step the editor committed and applied (`heard` of its session). */
    commit(ops: Op[]) {
      const p = host.project();
      if (!ops.length || !p) return;
      if (paired)
        for (const part of cut(ops)) {
          const t = { i: ++sent, ops: part };
          pending.push(t);
          if (sync === "live") send({ t: "ops", ...t });
        }
      if (!p.dirty) host.mark(p.n, true);
    },
    /** The player opened or closed a project, not through `host.open`. */
    opened() {
      pending = [];
      lastSnap = 0;
      if (!linked) return;
      // a resolved peer follows and answers, one still deciding uses what it was sent
      if (sync !== "syncing") theirs = undefined;
      sync = "syncing";
      queue(say);
    },
    /** The window types the PIN the game shows. */
    pin(typed: string) {
      queue(() => {
        error = undefined;
        send({ t: "pin", pin: typed });
      });
    },
    /** The game asks the window of that letter to type a PIN. */
    pair(tag: string) {
      queue(() => {
        error = undefined;
        send({ t: "pair", window: tag });
      });
    },
    keep(side: Side) {
      queue(() => {
        send({ t: "keep", keep: side });
        return kept(side);
      });
    },
    unpair() {
      queue(() => send({ t: "unpair" }));
    },
    transport(action: Action) {
      if (linked && transport.test && as === "window") return;
      if (action.at !== undefined) host.clock.seek(action.at);
      transport = {
        v: transport.v + 1,
        playing: action.playing ?? transport.playing,
        at: host.clock.now(),
        time: gameNow(),
        rate: action.rate ?? transport.rate,
        sound: action.playing || action.hear ? as : transport.sound,
        test: action.test ?? transport.test,
      };
      follow();
      if (linked) speak();
      show();
    },
    close() {
      closed = true;
      clearTimeout(retry);
      clearTimeout(speaking);
      clearInterval(beat);
      ws?.close();
    },
  };
}

export type Link = ReturnType<typeof link>;
