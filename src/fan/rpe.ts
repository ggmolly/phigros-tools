import { ease } from "../editor/ease";
import type {
  RawChart,
  RawExtras,
  RawLine,
  RawLineExtras,
  RawLook,
  RawNote,
  RawSegment,
  UiPart,
} from "../player/chart";

// a Re:PhiEdit chart as an official chart (version 3) and its extras, a port of the game's mods/fancharts/rpe.lua:
// both must give the same chart, so every step runs in its order, and a number goes through nine digits as the
// game's json text does. chart-codec/README.md lists the extras

type Beat = [number, number, number];
type Ev<T = number> = {
  startTime: Beat;
  endTime: Beat;
  start: T;
  end: T;
  easingType?: number | null;
  easingLeft?: number | null;
  easingRight?: number | null;
};
type Layer = Record<string, Ev[] | null | undefined> | null;
export type RpeNote = {
  type: number;
  above: number;
  startTime: Beat;
  endTime: Beat;
  positionX: number;
  speed: number;
  isFake?: number | null;
  alpha?: number | null;
  size?: number | null;
  visibleTime?: number | null;
  yOffset?: number | null;
};
export type RpeLine = {
  father: number;
  rotateWithFather?: unknown;
  Texture?: string | null;
  attachUI?: string | null;
  zOrder?: number | null;
  notes?: RpeNote[] | null;
  eventLayers?: Layer[] | null;
  extended?: {
    colorEvents?: Ev<number[]>[] | null;
    textEvents?: Ev<string>[] | null;
    scaleXEvents?: Ev[] | null;
    scaleYEvents?: Ev[] | null;
  } | null;
};
export type RpeChart = {
  BPMList: { startTime: Beat; bpm: number }[];
  META: { offset: number };
  judgeLineList: RpeLine[];
};

const W = 1350; // RPE canvas
const H = 900;
// the most a baked event is off by: px, degrees, alpha, a colour's 0 to 255 and a scale
const TOL = { x: 0.5, y: 0.5, r: 0.1, a: 0.004, c: 1, s: 0.005 };
const TYPES = [1, 3, 4, 2] as const; // RPE tap, hold, flick, drag
// every list runs from FIRST to LAST: the game crashes on an empty list or past the last end
const FIRST = -999999;
const LAST = 1000000000;

/** what Lua takes as true: anything but nil and false */
const set = (v: unknown) => v != null && v !== false;

/**
 * a number as the game reads it back from the nine digits ("%.9g") it writes it with. C rounds an exact half
 * to the even digit and toPrecision rounds it up, so a half is rounded from just under it
 */
export function g9(x: number) {
  if (x === 0 || !Number.isFinite(x)) return x;
  const half =
    /5(e|$)/.test(x.toPrecision(10)) &&
    /^\d{8}[02468]50*$/.test(
      x
        .toPrecision(21)
        .replace(/e.*$|[-.]/g, "")
        .replace(/^0+/, ""),
    );
  return Number((half ? x * (1 - 2 ** -52) : x).toPrecision(9));
}

// to the nearest integer, a half to the even one
function round(x: number) {
  const f = Math.floor(x);
  const d = x - f;
  return d > 0.5 || (d === 0.5 && Math.abs(f % 2) === 1) ? f + 1 : f;
}

const beat = (t: Beat) => t[0] + t[1] / t[2];

type Mark = { beat: number; sec: number; bpm: number };
type Clock = (t: Beat) => number;

// the bpm list's marks, and beats ([bar, num, den]) to seconds through them
function newClock(bpms: RpeChart["BPMList"]): [Mark[], Clock] {
  const marks: Mark[] = [];
  bpms.forEach((b, i) => {
    const at = beat(b.startTime);
    const prev = marks[i - 1];
    marks[i] = {
      beat: at,
      sec: prev ? prev.sec + ((at - prev.beat) * 60) / prev.bpm : 0,
      bpm: b.bpm,
    };
  });
  return [
    marks,
    (t) => {
      const at = beat(t);
      let mark = marks[0]!;
      for (const m of marks) if (m.beat <= at) mark = m;
      return mark.sec + ((at - mark.beat) * 60) / mark.bpm;
    },
  ];
}

type Knot = {
  i: number;
  s: number;
  e: number;
  a: number;
  b: number;
  kind: number;
  l: number;
  r: number;
};
type Channel = Knot[] & { eased: boolean };

// one event list sorted by start, events of the same start in the chart's order. `eased` says it runs back past its
// first event, see at()
function channel(events: Ev[], clock: Clock, scale: number, eased: boolean): Channel {
  const knots = events
    .map((e, i) => ({
      i,
      s: clock(e.startTime),
      e: clock(e.endTime),
      a: e.start * scale,
      b: e.end * scale,
      kind: eased ? (e.easingType ?? 1) : 1,
      l: e.easingLeft ?? 0,
      r: e.easingRight ?? 1,
    }))
    .sort((x, y) => x.s - y.s || x.i - y.i);
  return Object.assign(knots, { eased });
}

// a channel at t: its last event started by then says. before the first, an eased list runs that event's easing back
// from its start as Phira does (a line shrinking to a scale at beat 300 is that much larger before), others hold its
// start. with `left` an event starting at t hasn't started, unless it has no length
function at(ev: Channel, t: number, left?: boolean) {
  let lo = 0;
  let hi = ev.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2);
    const s = ev[mid - 1]!.s;
    if (s < t || (s === t && !left)) lo = mid;
    else hi = mid - 1;
  }
  while (left && lo < ev.length && ev[lo]!.s === t && ev[lo]!.e === t) lo++;
  let v = ev[lo - 1];
  if (!v) {
    v = ev[0]!;
    if (!ev.eased || v.e === v.s) return v.a;
  } else if (t >= v.e) return v.b;
  const from = ease(v.kind, v.l);
  const to = ease(v.kind, v.r);
  if (from === to) return v.a;
  return (
    v.a +
    (v.b - v.a) *
      ((ease(v.kind, v.l + ((v.r - v.l) * (t - v.s)) / (v.e - v.s)) - from) / (to - from))
  );
}

function total(channels: Channel[], t: number, left?: boolean) {
  let sum = 0;
  for (const ev of channels) sum += at(ev, t, left);
  return sum;
}

function stamps(channels: Knot[][], times: number[]) {
  for (const ev of channels) for (const e of ev) times.push(e.s, e.e);
  return times;
}

type Curve = (t: number, left?: boolean) => number[];
type Seg = { a: number; b: number; va: number[]; vb: number[]; lo: number[]; hi: number[] };

// if f leaves the line from va at a to vb at b by more than tol
function bends(f: Curve, a: number, b: number, va: number[], vb: number[], tol: number[]) {
  for (let k = 1; k <= (b - a > 0.002 ? 3 : 0); k++) {
    const m = a + ((b - a) * k) / 4;
    const vm = f(m);
    for (let i = 0; i < va.length; i++)
      if (Math.abs(vm[i]! - (va[i]! + ((vb[i]! - va[i]!) * (m - a)) / (b - a))) > tol[i]!)
        return true;
  }
  return false;
}

// linear segments following f within tol, merged when collinear
function bake(f: Curve, times: number[], tol: number[]): Seg[] {
  times.sort((x, y) => x - y);
  const segs: Seg[] = [];
  const split = (a: number, b: number, va: number[], vb: number[]) => {
    if (bends(f, a, b, va, vb, tol)) {
      const m = (a + b) / 2;
      const vm = f(m);
      split(a, m, va, vm);
      split(m, b, vm, vb);
      return;
    }
    const p = segs.at(-1);
    let fits = true;
    for (let i = 0; i < (p ? p.va.length : 0); i++) {
      const x = p!.va[i]!;
      // the slopes from x passing within tol / 4 of every point the run has merged, so a long run can't drift
      p!.lo[i] = Math.max(p!.lo[i]!, (p!.vb[i]! - tol[i]! / 4 - x) / (p!.b - p!.a));
      p!.hi[i] = Math.min(p!.hi[i]!, (p!.vb[i]! + tol[i]! / 4 - x) / (p!.b - p!.a));
      const slope = (vb[i]! - x) / (b - p!.a);
      fits &&=
        Math.abs(p!.vb[i]! - va[i]!) <= tol[i]! / 4 && p!.lo[i]! <= slope && slope <= p!.hi[i]!;
    }
    if (p && fits) {
      p.b = b;
      p.vb = vb;
    } else {
      const far = Number.POSITIVE_INFINITY;
      segs.push({ a, b, va, vb, lo: [-far, -far, -far], hi: [far, far, far] });
    }
  };
  for (let i = 1; i < times.length; i++) {
    const a = times[i - 1]!;
    const b = times[i]!;
    if (a < b) split(a, b, f(a), f(b, true));
  }
  return segs.length ? segs : [{ a: 0, b: 1, va: f(0), vb: f(0), lo: [], hi: [] }];
}

const flat = (g: Seg) => g.va.every((x, i) => x === g.vb[i]);

// segments as official events, in ticks. a list runs from FIRST to LAST: a flat end is stretched there, a sloped
// one gets a flat event to stretch
function official<T>(segs: Seg[], tick: number, pack: (va: number[], vb: number[]) => T) {
  const first = segs[0]!;
  const last = segs.at(-1)!;
  if (!flat(first)) segs.unshift({ ...first, b: first.a, vb: first.va });
  if (!flat(last)) segs.push({ ...last, a: last.b, va: last.vb });
  return segs.map((g, i) => ({
    startTime: g9(i === 0 ? FIRST : g.a / tick),
    endTime: g9(i === segs.length - 1 ? LAST : g.b / tick),
    ...pack(g.va, g.vb),
  }));
}

// the times a line's notes aren't drawn, from its alpha baked in 0 to 255: Phira draws none while it's below 0
function hidden(segs: Seg[], tick: number) {
  const spans: { s: number; e: number }[] = [];
  segs.forEach((g, i) => {
    const va = g.va[0]!;
    const vb = g.vb[0]!;
    if (va >= 0 && vb >= 0) return;
    const cut = g.a + ((g.b - g.a) * va) / (va - vb);
    const s = va < 0 ? (i === 0 ? Number.NEGATIVE_INFINITY : g.a) : cut;
    const e = vb < 0 ? (i === segs.length - 1 ? Number.POSITIVE_INFINITY : g.b) : cut;
    const p = spans.at(-1);
    if (p && p.e === s) p.e = e;
    else spans.push({ s, e });
  });
  return spans.map(({ s, e }) => ({
    startTime: g9(s === Number.NEGATIVE_INFINITY ? FIRST : s / tick),
    endTime: g9(e === Number.POSITIVE_INFINITY ? LAST : e / tick),
  }));
}

const pair = (va: number[], vb: number[]) => ({ start: g9(va[0]!), end: g9(vb[0]!) });
const position = (va: number[], vb: number[]) => ({
  start: g9(va[0]! / W + 0.5),
  end: g9(vb[0]! / W + 0.5),
  start2: g9(va[1]! / H + 0.5),
  end2: g9(vb[1]! / H + 0.5),
});
const rgb = (va: number[], vb: number[]) => ({
  start: va.map((x) => g9(x / 255)),
  end: vb.map((x) => g9(x / 255)),
});
const ZERO = (): Seg[] => [{ a: 0, b: 1, va: [0], vb: [0], lo: [], hi: [] }];

type Placed = { time: number; i: number; note: RawNote; look: RawLook };

// the notes in time order, a real note that looks its own way added to looks by its place in it
function written(notes: Placed[], looks?: RawLineExtras["looks"] & {}, above?: 0 | 1) {
  notes.sort((x, y) => x.time - y.time || x.i - y.i);
  notes.forEach((n, i) => {
    if (looks && Object.keys(n.look).length) looks.push({ above: above!, i, ...n.look });
  });
  return notes.map((n) => n.note);
}

// how a note at sec looks when it isn't the default. RPE's alpha is 0 to 255, its yOffset pixels of a 900 high
// screen at the note's speed, which an official floor unit crosses 540 of
function look(n: RpeNote, sec: number): RawLook {
  return {
    ...((n.alpha ?? 255) < 255 ? { alpha: g9(Math.max(0, n.alpha!) / 255) } : {}),
    ...((n.size ?? 1) !== 1 ? { size: g9(n.size!) } : {}),
    ...((n.visibleTime ?? sec) < sec ? { visibleTime: g9(n.visibleTime!) } : {}),
    ...((n.yOffset ?? 0) !== 0 ? { yOffset: g9((n.yOffset! * n.speed) / 540) } : {}),
  };
}

/** a number as Lua's tonumber reads it, undefined when it isn't one. Lua's integers have no -0 */
export function tonumber(text: string) {
  const s = text.replace(/^[ \t\n\v\f\r]+|[ \t\n\v\f\r]+$/g, "");
  const hex = /^[-+]?0[xX][\da-fA-F]+$/.test(s);
  if (!hex && !/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) return;
  const n = Number(s.replace(/^[-+]/, "")) * (s[0] === "-" ? -1 : 1);
  return n === 0 && (hex || !/[.eE]/.test(s)) ? 0 : n;
}

const chars = (s: string, n: number) => Array.from(s).slice(0, n).join("");

// the text between x and y at p (0 to 1) as Phira writes it: numbers marked %P% count, a text grows from or
// shrinks to its start, anything else stays x
function typed(x: string, y: string, p: number): string {
  const nx = x.replaceAll("%P%", "");
  const ny = y.replaceAll("%P%", "");
  if (nx !== x && ny !== y) {
    if (p >= 1) return ny;
    if (p <= 0) return nx;
    const a = tonumber(nx) ?? 0;
    const b = tonumber(ny) ?? 0;
    return (a + p * (b - a)).toFixed(a % 1 === 0 && b % 1 === 0 ? 0 : 3);
  }
  p = Math.min(1, Math.max(0, p));
  if (y === "") [x, y, p] = [y, nx, 1 - p];
  const lx = Array.from(x).length;
  const ly = Array.from(y).length;
  if (x === "") return chars(y, Math.floor(p * ly + 0.5));
  if (y.startsWith(x)) return chars(y, lx + Math.floor((ly - lx) * p));
  if (x.startsWith(y)) return chars(x, ly + Math.floor((lx - ly) * (1 - p) + 0.5));
  return nx;
}

// text events as the steps of what the line says, one a tick at most while an event runs
function says(events: Ev<string>[], clock: Clock, tick: number) {
  const out: { time: number; text: string }[] = [];
  let last = "";
  const say = (t: number, text: string) => {
    if (text !== last) out.push({ time: g9(t / tick), text });
    last = text;
  };
  for (const e of events) {
    const s = clock(e.startTime);
    const to = clock(e.endTime);
    const kind = e.easingType ?? 1;
    const l = e.easingLeft ?? 0;
    const r = e.easingRight ?? 1;
    const from = ease(kind, l);
    const till = ease(kind, r);
    const still = e.start === e.end || to === s || from === till;
    for (let k = 0; k <= (still ? 0 : Math.ceil((to - s) / tick) - 1); k++) {
      const t = s + k * tick;
      const p = still ? 0 : (ease(kind, l + ((r - l) * (t - s)) / (to - s)) - from) / (till - from);
      say(t, typed(e.start, e.end, p));
    }
    say(to, typed(e.start, e.end, 1));
  }
  return out;
}

/** the chart (RPE json) as an official chart with its extras. `between` runs between lines, to stop a long one */
export function convert(chart: RpeChart, between?: () => void): RawChart {
  const [marks, clock] = newClock(chart.BPMList);
  const lines = chart.judgeLineList;
  let finish = 0;
  let real = false;
  for (const l of lines)
    for (const n of l.notes ?? []) {
      finish = Math.max(finish, clock(n.endTime));
      real ||= n.isFake !== 1;
    }
  if (!real) throw new Error("This chart has no notes");
  // the game bursts a held note every half beat of its line's bpm, so lines get the song's longest-lasting bpm,
  // which also sets the time unit notes are rounded to (1/32 beat)
  const spent = new Map<number, number>();
  marks.forEach((m, i) => {
    spent.set(m.bpm, (spent.get(m.bpm) ?? 0) + Math.max(0, (marks[i + 1]?.sec ?? finish) - m.sec));
  });
  let bpm = marks[0]!.bpm;
  for (const m of marks) if (spent.get(m.bpm)! > spent.get(bpm)!) bpm = m.bpm;
  const tick = 1.875 / bpm;

  // a line's event lists of one kind, one per layer that has some
  const channels = (l: RpeLine, key: string, scale: number, eased: boolean) =>
    (l.eventLayers ?? []).flatMap((layer) => {
      const events = layer?.[key];
      return events?.length ? [channel(events, clock, scale, eased)] : [];
    });

  const xs = lines.map((l) => channels(l, "moveXEvents", 1, true));
  const ys = lines.map((l) => channels(l, "moveYEvents", 1, true));
  // RPE turns clockwise, the official format counterclockwise
  const rot = lines.map((l) => channels(l, "rotateEvents", -1, true));

  // a line's angle, its parent's added when it turns with it
  const turn = (i: number, t: number, left?: boolean): number => {
    const own = total(rot[i]!, t, left);
    const father = lines[i]!.father;
    return set(lines[i]!.rotateWithFather) && father >= 0 ? own + turn(father, t, left) : own;
  };

  // a line's place in RPE pixels: a child moves in its parent's rotated frame
  const place = (i: number, t: number, left?: boolean): [number, number] => {
    const x = total(xs[i]!, t, left);
    const y = total(ys[i]!, t, left);
    const father = lines[i]!.father;
    if (father < 0) return [x, y];
    const [fx, fy] = place(father, t, left);
    const r = turn(father, t, left) * (Math.PI / 180);
    return [fx + x * Math.cos(r) - y * Math.sin(r), fy + x * Math.sin(r) + y * Math.cos(r)];
  };

  // when a line or one above it starts or ends a move or a turn
  const lineage = (i: number, times: number[]): number[] => {
    stamps(xs[i]!, stamps(ys[i]!, stamps(rot[i]!, times)));
    return lines[i]!.father >= 0 ? lineage(lines[i]!.father, times) : times;
  };

  // an extended event list as baked segments, undefined when it never leaves `rest`: a scale (rest 1), or a
  // colour's three values (rest 255, which it also holds before its first event)
  const extended = (
    events: Ev[] | Ev<number[]>[] | null | undefined,
    tol: number,
    rest: number,
  ) => {
    if (!events?.length) return;
    const list = Array.from({ length: rest === 255 ? 3 : 1 }, (_, c) =>
      channel(
        rest === 255
          ? [
              { startTime: [0, 0, 1], endTime: [0, 0, 1], start: rest, end: rest },
              ...(events as Ev<number[]>[]).map((e) => ({
                ...e,
                start: e.start[c]!,
                end: e.end[c]!,
              })),
            ]
          : (events as Ev[]),
        clock,
        1,
        true,
      ),
    );
    const segs = bake((t, left) => list.map((ev) => at(ev, t, left)), stamps(list, [0]), [
      tol,
      tol,
      tol,
    ]);
    return segs.some((g) => g.va.some((x, c) => x !== rest || g.vb[c] !== rest)) ? segs : undefined;
  };

  const out: RawLine[] = [];
  const extras: RawLineExtras[] = [];
  lines.forEach((l, i) => {
    between?.();
    const ext = l.extended ?? {};
    const texture = l.Texture !== "line.png" && set(l.Texture) ? l.Texture! : undefined;
    const words = ext.textEvents?.length ? ext.textEvents : undefined;
    const tint = extended(ext.colorEvents, TOL.c, 255);
    const wide = extended(ext.scaleXEvents, TOL.s, 1);
    const tall = extended(ext.scaleYEvents, TOL.s, 1);
    const ui = set(l.attachUI);
    // the game can only draw a plain line, so such a line is hidden there and the extras say how it shows
    const drawn = texture !== undefined || words || ui || tint || wide || tall;
    const alpha = channels(l, "alphaEvents", 1 / 255, true);
    const fades = bake(
      (t, left) => [Math.min(1, Math.max(0, total(alpha, t, left)))],
      stamps(alpha, [0]),
      [TOL.a],
    );
    const hide = hidden(
      bake((t, left) => [total(alpha, t, left) * 255], stamps(alpha, [0]), [0.5]),
      tick,
    );
    const shown = fades.some((g) => g.va[0] !== 0 || g.vb[0] !== 0);

    // RPE speed is px/s, 1 official is 0.6 screens/s
    const speed = channels(l, "speedEvents", 2 / 9, false);
    const bounds = stamps(speed, [0]).sort((x, y) => x - y);
    const sp: { a: number; b: number; v: number; fp: number }[] = [];
    const step = (a: number, b: number) => {
      const v = total(speed, (a + b) / 2);
      const p = sp.at(-1);
      if (p && p.v === v) p.b = b;
      else sp.push({ a, b, v, fp: 0 });
    };
    for (let k = 1; k < bounds.length; k++) {
      const a = bounds[k - 1]!;
      const b = bounds[k]!;
      // steps of 50 ms: a linear ramp's mean over a step is its midpoint value, so the floor stays exact
      const n = Math.max(1, Math.ceil((b - a) / 0.05));
      for (let j = 0; j <= (a < b ? n - 1 : -1); j++)
        step(a + ((b - a) * j) / n, a + ((b - a) * (j + 1)) / n);
    }
    step(bounds.at(-1)!, bounds.at(-1)! + 1000);
    // the game reads an event's ticks and speed as floats and sums the line's scroll from them: notes are placed on
    // the same sums, or one resting on its line sits below it by the rounding and isn't drawn
    let fp = 0;
    const speedEvents = sp.map((g, k) => {
      const s = Math.fround(g.a / tick);
      const e = Math.fround(g.b / tick);
      g.a = s * tick;
      g.b = e * tick;
      g.v = Math.fround(g.v);
      g.fp = fp;
      fp += (g.b - g.a) * g.v;
      return {
        startTime: g9(s),
        endTime: g9(k === sp.length - 1 ? LAST : e),
        value: g9(g.v),
      };
    });
    // how far the line has scrolled at t: the steps before t's summed, then what its own adds
    const floor = (t: number) => {
      let lo = 0;
      let hi = sp.length - 1;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (t <= sp[mid]!.b) hi = mid;
        else lo = mid + 1;
      }
      const g = sp[lo]!;
      return g.fp + (Math.min(t, g.b) - g.a) * g.v;
    };

    const lists = { above: [], below: [], fakeAbove: [], fakeBelow: [] } as Record<
      string,
      Placed[]
    >;
    (l.notes ?? []).forEach((n, k) => {
      const t0 = round(clock(n.startTime) / tick);
      const t1 = round(clock(n.endTime) / tick);
      const kind = TYPES[n.type - 1];
      if (!kind) throw new Error(`Unknown note type ${n.type}`);
      const from = floor(t0 * tick);
      const hold = kind === 3 ? t1 - t0 : 0;
      // an official hold's speed is its body's length per second: the line's mean speed over it
      const rate = hold !== 0 ? ((floor(t1 * tick) - from) / (hold * tick)) * n.speed : n.speed;
      const fake = n.isFake === 1;
      const seen = look(n, clock(n.startTime));
      const note = {
        type: kind,
        time: t0,
        positionX: g9(n.positionX / (W * 0.05625)),
        holdTime: hold,
        speed: g9(rate),
        floorPosition: g9(from),
      };
      lists[n.above === 1 ? (fake ? "fakeAbove" : "above") : fake ? "fakeBelow" : "below"]!.push({
        time: t0,
        i: k,
        look: seen,
        note: fake ? { ...note, ...seen } : note,
      });
    });

    const { above, below, fakeAbove, fakeBelow } = lists as Record<string, Placed[]>;
    if (!(above!.length || below!.length || fakeAbove!.length || fakeBelow!.length || shown || ui))
      return;
    const times = lineage(i, [0]);
    const moves = bake((t, left) => place(i, t, left), times, [TOL.x, TOL.y]);
    const turns = bake((t, left) => [turn(i, t, left)], times, [TOL.r]);
    const looks: RawLineExtras["looks"] & {} = [];
    const notesAbove = written(above!, looks, 1);
    const notesBelow = written(below!, looks, 0);
    const more: RawLineExtras = {
      ...(fakeAbove!.length ? { fakeAbove: written(fakeAbove!) } : {}),
      ...(fakeBelow!.length ? { fakeBelow: written(fakeBelow!) } : {}),
      ...(looks.length ? { looks } : {}),
      ...(texture !== undefined ? { texture } : {}),
      ...(words ? { text: says(words, clock, tick) } : {}),
      ...(ui ? { ui: l.attachUI as UiPart } : {}),
      ...((l.zOrder ?? 0) !== 0 ? { z: g9(l.zOrder!) } : {}),
      ...(tint ? { color: official(tint, tick, rgb) } : {}),
      ...(wide ? { scaleX: official(wide, tick, pair) } : {}),
      ...(tall ? { scaleY: official(tall, tick, pair) } : {}),
      ...(drawn ? { alpha: official(fades, tick, pair) } : {}),
      ...(hide.length ? { hide } : {}),
    };
    out.push({
      bpm: g9(bpm),
      notesAbove,
      notesBelow,
      speedEvents,
      judgeLineMoveEvents: official(moves, tick, position),
      judgeLineRotateEvents: official(turns, tick, pair),
      judgeLineDisappearEvents: official(drawn ? ZERO() : fades, tick, pair) as RawSegment[],
    });
    extras.push(more);
  });
  const any = extras.some((more) => Object.keys(more).length);
  return {
    formatVersion: 3,
    offset: g9(chart.META.offset / 1000),
    judgeLineList: out,
    ...(any ? { extras: { lines: extras } satisfies RawExtras } : {}),
  };
}
