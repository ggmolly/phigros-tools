import {
  apply,
  cut,
  DRIFT,
  type Have,
  type Op,
  outcome,
  type Project,
  SAY_EVERY,
  type Side,
  snapshot,
  TICK,
  type Transport,
  transportOff,
  transportTarget,
  VERSION,
} from "./coo";
import { songHash } from "./editor/audio";
import { emptyProject } from "./editor/projects";
import { BURST, type Desk, DOMAIN, type EditorError, MAX_AUDIO, PART } from "./editor-pair";
import type { Signer } from "./phigrospp";
import type { Clock } from "./player/clock";

// the editor's end of its link with the game, ported message for message by link.lua: see the wiki's Editor.md
// it can also play the game's end, to try the link with two windows

export interface Action {
  playing?: boolean;
  at?: number;
  rate?: number;
  hear?: true;
  test?: boolean;
}

export interface Host {
  project(): { doc: Project; n: number; dirty: boolean; edited: number } | undefined;
  // marks are saved with the document, never ahead of it
  mark(n: number, dirty: boolean): void;
  remote(ops: Op[]): void;
  // outside the undo history
  load(doc: Project): void;
  // an empty project of that id, `n` 0 and not dirty, when the store lacks it
  open(id: string): Promise<void>;
  fork(): Promise<void>;
  // the song or a file of the open project, by its hash
  readFile(hash: string): Promise<Uint8Array<ArrayBuffer> | undefined>;
  saveFile(bytes: Uint8Array<ArrayBuffer>, file: Wanted): Promise<void>;
  // moved only through `transport` while linked
  clock: Pick<
    Clock,
    "now" | "seek" | "play" | "pause" | "setRate" | "setVolume" | "playing" | "rate"
  >;
}

export interface LinkState {
  desk?: Desk;
  paired: boolean;
  // receiving: the project comes whole from the other end and is read only meanwhile
  sync: "idle" | "syncing" | "receiving" | "live";
  question?: { what: "project" | "version"; game: Have; window: Have };
  pin?: string;
  error?: EditorError;
  // `test`: the game plays the chart and the window follows with its controls off
  transport: Transport;
  // the file arriving, the last that couldn't, those too big to be sent ("" names the song)
  file?: { name?: string; got: number; size: number };
  failed?: { name?: string; why: "none" | "hash" };
  big: string[];
  // the side to update before the two can pair, running an older version of the project's format
  update?: Side;
}

/** a file the other end has, the song when it has no name */
export type Wanted = { hash: string; size: number; type: string; name?: string };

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

// pings at each link then every PING_EVERY ms, the clock offset comes from the fastest of the last SAMPLES
const PINGS = 5;
const PING_EVERY = 10_000;
const SAMPLES = 8;
const FATAL: EditorError[] = ["auth", "no-profile", "full", "elsewhere"];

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

// without a signer it never connects and only moves the clock, so the editor plays the same way paired or not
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

  // the hashes this end has, and those that failed since the link
  const present = new Set<string>();
  const skipped = new Set<string>();
  let file:
    | (Wanted & {
        bytes: Uint8Array<ArrayBuffer>;
        got: number;
        parts: number;
        asked: boolean;
        retried: boolean;
      })
    | undefined;
  let failed: LinkState["failed"];
  let big: string[] = [];
  let update: Side | undefined;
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
      file: file && { name: file.name, got: file.got, size: file.size },
      failed,
      big,
      update,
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
        return wantFiles();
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
          const bytes = await host.readFile(m.hash);
          held = bytes && { hash: m.hash, bytes };
        }
        if (!held) return send({ t: "none", hash: m.hash });
        const end = Math.min(held.bytes.length, m.from + BURST * PART);
        for (let from = m.from; from < end; from += PART)
          ws?.send(held.bytes.subarray(from, Math.min(from + PART, end)));
        return;
      }
      case "none":
        if (file?.hash !== m.hash) return;
        return fail("none");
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
    update = failed = undefined;
    skipped.clear();
    if (file) file.asked = false;
    if (told) send({ t: "transport", ...transport });
    follow();
    return say();
  }

  function down() {
    sync = "idle";
    theirs = asking = aside = undefined;
    if (file) file.asked = false;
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
    present.clear();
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
          v: VERSION,
        }
      : { id: "", name: "", edited: 0, count: 0, n: 0, dirty: false, ahead: 0, v: VERSION };
    send({ t: "have", ...mine });
    return decide();
  }

  async function decide(): Promise<void> {
    if (sync !== "syncing" || !mine || !theirs) return;
    const { game, window } = sides(mine, theirs);
    const o = outcome(game, window);
    asking = undefined;
    if (o.do === "update") {
      update = o.side;
      return send({ t: "unpair" });
    }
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
    return wantFiles();
  }

  // the song then the project's files this end lacks, one at a time, each by its hash
  async function wantFiles() {
    const doc = host.project()?.doc;
    if (!doc) return;
    const wanted: Wanted[] = doc.files.map((f) => ({
      hash: f.hash,
      size: f.size,
      type: f.mime,
      name: f.id,
    }));
    if (doc.meta.audio) wanted.unshift(doc.meta.audio);
    big = wanted.filter((w) => w.size > MAX_AUDIO).map((w) => w.name ?? "");
    if (file && wanted.some((w) => w.hash === file!.hash)) {
      if (!file.asked) ask();
      return;
    }
    file = undefined;
    for (const w of wanted) {
      if (w.size > MAX_AUDIO || present.has(w.hash) || skipped.has(w.hash)) continue;
      if (await host.readFile(w.hash)) {
        present.add(w.hash);
        continue;
      }
      file = {
        ...w,
        bytes: new Uint8Array(w.size),
        got: 0,
        parts: 0,
        asked: false,
        retried: false,
      };
      return ask();
    }
  }

  const ask = () => {
    if (!file) return;
    file.asked = true;
    file.parts = 0;
    send({ t: "want", hash: file.hash, from: file.got });
  };

  function fail(why: "none" | "hash") {
    skipped.add(file!.hash);
    failed = { name: file!.name, why };
    file = undefined;
    return wantFiles();
  }

  // a part of the file, the next after what came, BURST of them after each `want`
  async function part(bytes: Uint8Array) {
    if (!file?.asked) return;
    if (file.got + bytes.length > file.size) return fail("hash");
    file.bytes.set(bytes, file.got);
    file.got += bytes.length;
    file.parts += 1;
    if (file.got < file.size) {
      if (file.parts === BURST) ask();
      return;
    }
    file.asked = false;
    const { bytes: whole, hash, size, type, name } = file;
    if ((await songHash(whole)) === hash) {
      await host.saveFile(whole, { hash, size, type, name });
      present.add(hash);
      file = undefined;
      return wantFiles();
    }
    if (file.retried) return fail("hash");
    file.retried = true;
    file.got = 0;
    ask();
  }

  function follow() {
    const { clock } = host;
    if (clock.rate !== transport.rate) clock.setRate(transport.rate);
    if (transport.playing && !clock.playing) void clock.play();
    if (!transport.playing && clock.playing) clock.pause();
    const now = gameNow();
    if (transportOff(transport, clock.now(), now)) clock.seek(transportTarget(transport, now));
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
    const said = transportTarget(transport, gameNow());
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
    subscribe(watcher: () => void) {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
    // a step the editor already committed and applied (`heard` of its session)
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
    // the player opened or closed a project, not through `host.open`
    opened() {
      pending = [];
      lastSnap = 0;
      present.clear();
      if (!linked) return;
      // a resolved peer follows and answers, one still deciding uses what it was sent
      if (sync !== "syncing") theirs = undefined;
      sync = "syncing";
      queue(say);
    },
    pin(typed: string) {
      queue(() => {
        error = undefined;
        send({ t: "pin", pin: typed });
      });
    },
    // the game asks the window with that letter to type a PIN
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
