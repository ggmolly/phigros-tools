import {
  EASES,
  ease,
  type RawChart,
  type RawEffect,
  type RawExtras,
  type RawLine,
  type RawLineExtras,
  type RawLook,
  type RawNote,
  type RawSegment,
  type RawVideo,
  type UiPart,
} from "../coo";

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
  bezier?: number | null;
  bezierPoints?: number[] | null;
};
type Layer = Record<string, Ev[] | null | undefined> | null;
type Rgb = [number, number, number];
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
  tint?: Rgb | null;
  tintHitEffects?: Rgb | null;
  judgeArea?: number | null;
  hitsound?: string | null;
};
/** a point of a control list: its distance `x`, the easing to it and its value under the list's key */
type Ctrl = { easing: number; x: number } & Record<string, number>;
export type RpeLine = {
  father?: number | null;
  rotateWithFather?: unknown;
  Texture?: string | null;
  attachUI?: string | null;
  zOrder?: number | null;
  isCover?: number | null;
  notes?: RpeNote[] | null;
  eventLayers?: Layer[] | null;
  alphaControl?: Ctrl[] | null;
  sizeControl?: Ctrl[] | null;
  posControl?: Ctrl[] | null;
  yControl?: Ctrl[] | null;
  extended?: {
    colorEvents?: Ev<number[]>[] | null;
    textEvents?: Ev<string>[] | null;
    scaleXEvents?: Ev[] | null;
    scaleYEvents?: Ev[] | null;
    paintEvents?: Ev[] | null;
    gifEvents?: Ev[] | null;
    inclineEvents?: Ev[] | null;
  } | null;
};
export type RpeChart = {
  BPMList: { startTime: Beat; bpm: number }[];
  META: { offset: number; RPEVersion?: unknown };
  judgeLineList: RpeLine[];
};

const W = 1350; // RPE canvas
const H = 900;
// the most a baked event is off by: px, degrees, alpha, a colour's 0 to 255 and a scale
const TOL = { x: 0.5, y: 0.5, r: 0.1, a: 0.004, c: 1, s: 0.005 };
const TYPES = [1, 3, 4, 2] as const; // RPE tap, hold, flick, drag
const SPEED = 2 / 9; // RPE speed is px/s, 1 official is 0.6 screens/s
const EPS = 1e-5; // Phira's
// Phira's own hit sounds, and the one each RPE note type has
const BUILTIN = new Map([
  ["tap.mp3", "tap"],
  ["drag.mp3", "drag"],
  ["flick.mp3", "flick"],
]);
const OWN = ["tap", "tap", "flick", "drag"];
const PRESETS = new Set(
  "chromatic circleBlur fisheye glitch grayscale noise pixel radialBlur shockwave vignette".split(
    " ",
  ),
);
// a line's control lists (posControl...) as [list, value key, extras key, tol, relative]
const CONTROLS = [
  ["alphaControl", "alpha", "alpha", TOL.a, false],
  ["sizeControl", "size", "size", TOL.s, true],
  ["posControl", "pos", "x", TOL.s, true],
  ["yControl", "y", "speed", TOL.s, true],
] as const;
// every list runs from FIRST to LAST: the game crashes on an empty list or past the last end
const FIRST = -999999;
const LAST = 1000000000;

/** what Lua takes as true: anything but nil and false */
const set = (v: unknown) => v != null && v !== false;

/**
 * a number as the game reads it back from the nine digits ("%.9g") it writes it with. C rounds an exact half
 * to the even digit and toPrecision rounds it up, so a half is rounded from just under it. a half has ten digits
 * ending in 5, which a double with more than 14 bits below its point can't
 */
export function g9(x: number) {
  if (x === 0 || !Number.isFinite(x)) return x;
  const half =
    Number.isInteger(x * 16384) &&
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

// Phira plays an easing it doesn't know (0, negative, past 29) as linear
const easing = (n?: number | null) => (n && n >= 1 && n <= 29 ? n : 1);

// a manifest's value as Phira reads it, whether the manifest gave a string (a line of info.yml) or not (json)
const number = (v: unknown) =>
  typeof v === "number" ? v : typeof v === "string" ? tonumber(v) : undefined;
const yes = (v: unknown) => String(v).toLowerCase() === "true";
// META.RPEVersion as Phira reads it: a whole number, or a string of one, within an int32, else 160
const version = (v: unknown) => {
  const n = typeof v === "string" ? (/^[-+]?\d+$/.test(v) ? Number(v) : undefined) : v;
  return typeof n === "number" && n % 1 === 0 && n >= -(2 ** 31) && n < 2 ** 31 ? n : 160;
};

type Mark = { beat: number; sec: number; bpm: number };
type Clock = (t: Beat) => number;

// the bpm list's marks, and beats ([bar, num, den]) to seconds through them
export function newClock(bpms: RpeChart["BPMList"]): [Mark[], Clock] {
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

type Y = (x: number) => number;
// a key eases to the next by y, or holds without. `top` is the latest time up to it, see cursor()
type Key<T = number> = { t: number; v: T; y?: Y; top: number };
type Channel<T = number> = Key<T>[] & { hint?: number };
// an easing as tween() picks it: y, then the RPE number and the part of it played (none for a bezier)
type Tween = [y: Y | undefined, n?: number, l?: number, r?: number];

// the easings as y(x), x from 0 to 1, by RPE number: CURVE[n - 1]
const CURVE = EASES.map((_, i) => (x: number) => ease(i + 1, x));
const LINEAR = CURVE[0]!;

// easing n from l to r played as a whole (Phira's ClampedTween), undefined when it doesn't move: Phira divides by 0
// there
function slice(n: number, l: number, r: number): Y | undefined {
  const from = ease(n, l);
  const to = ease(n, r);
  if (from === to) return;
  return (x) => (ease(n, l + (r - l) * x) - from) / (to - from);
}

// the bezier easing from (0, 0) to (1, 1) through [x1, y1, x2, y2], solved for x as Phira's BezierTween does
function bezier(p: number[]): Y {
  const [x1, y1, x2, y2] = p as [number, number, number, number];
  const sample = (a1: number, a2: number, t: number) =>
    ((((a1 - a2) * 3 + 1) * t + (a2 * 3 - a1 * 6)) * t + a1 * 3) * t;
  const slope = (a1: number, a2: number, t: number) =>
    (((a1 - a2) * 3 + 1) * 3 * t + (a2 * 3 - a1 * 6) * 2) * t + a1 * 3;
  const samples = Array.from({ length: 21 }, (_, i) => sample(x1, x2, i * 0.05));
  return (x) => {
    if (x === 0 || x === 1) return x;
    const id = Math.min(x > 0 ? Math.floor(x / 0.05) : 0, 19);
    let t = 0.05 * (id + (x - samples[id]!) / (samples[id + 1]! - samples[id]!));
    const s = slope(x1, x2, t);
    if (s >= 1e-3) {
      for (let k = 0; k < 4; k++) {
        const d = slope(x1, x2, t);
        if (d <= 1e-7) break;
        t -= (sample(x1, x2, t) - x) / d;
      }
    } else if (s > 1e-7) {
      let lo = 0.05 * id;
      let hi = 0.05 * (id + 1);
      t = (lo + hi) / 2;
      for (let k = 0; k < 10; k++) {
        const d = sample(x1, x2, t) - x;
        if (Math.abs(d) <= 1e-7) break;
        if (d > 0) hi = t;
        else lo = t;
        t = (lo + hi) / 2;
      }
    }
    return sample(y1, y2, t);
  };
}

// Phira's key of bezier points (bezier_key): each to 2 decimals, the first two folded into one 16 bit number, so
// points that differ a little or fold the same share a key
function bezierKey(p: number[]) {
  const int = (v: number) => {
    const x = Math.fround(Math.fround(v) * 100);
    return Math.max(-32768, Math.min(32767, x < 0 ? -Math.floor(0.5 - x) : Math.floor(x + 0.5)));
  };
  return `${(((int(p[0]!) * 100 + int(p[1]!)) % 65536) + 65536) % 65536} ${int(p[2]!)} ${int(p[3]!)}`;
}

// a line's event layers in order, a null one left out
const layersOf = (l: RpeLine) => (l.eventLayers ?? []).filter((layer) => layer != null);

// the event lists of a layer or of a line's extended events
const TIMED = [
  "alphaEvents",
  "moveXEvents",
  "moveYEvents",
  "rotateEvents",
  "speedEvents",
  "scaleXEvents",
  "scaleYEvents",
  "colorEvents",
  "textEvents",
  "inclineEvents",
  "gifEvents",
  "paintEvents",
];

// a time of no beat (n / 0) is NaN or never to Phira, so what is at one is left out
const timed = <T extends { startTime: Beat; endTime?: Beat }>(list: T[]) =>
  list.filter((e) => e.startTime[2] !== 0 && (e.endTime ?? e.startTime)[2] !== 0);

type Curves = Map<string, Y>;

// the chart's bezier easings by key, the first event of a key giving its curve to every other (get_bezier_map)
function beziers(chart: RpeChart): Curves {
  const curves: Curves = new Map();
  const add = (events?: Ev<unknown>[] | null) => {
    for (const e of events ?? []) {
      if ((e.bezier ?? 0) === 0) continue;
      const p = e.bezierPoints ?? [0, 0, 0, 0];
      const key = bezierKey(p);
      if (!curves.has(key)) curves.set(key, bezier(p));
    }
  };
  for (const l of chart.judgeLineList) {
    for (const layer of layersOf(l))
      for (const key of ["alphaEvents", "moveXEvents", "moveYEvents", "rotateEvents"])
        add(layer[key]);
    const ext = l.extended ?? {};
    for (const key of [
      "paintEvents",
      "scaleXEvents",
      "scaleYEvents",
      "gifEvents",
      "inclineEvents",
      "textEvents",
      "colorEvents",
    ] as const)
      add(ext[key]);
  }
  return curves;
}

// an event's easing as Phira picks it (RPEEvent::tween): its bezier from the chart's curves, else its RPE number
// whole or from easingLeft to easingRight. y(x) (undefined holds the start), then the number and the part it came from
function tween(e: Ev<unknown>, curves: Curves): Tween {
  if ((e.bezier ?? 0) !== 0) {
    const p = e.bezierPoints ?? [0, 0, 0, 0];
    return [curves.get(bezierKey(p)) ?? bezier(p)]; // a speed event's own: Phira has none for it and fails
  }
  const n = easing(e.easingType);
  const l = Math.min(1, Math.max(0, e.easingLeft ?? 0));
  const r = Math.min(1, Math.max(0, e.easingRight ?? 1));
  if (n === 1 || (l < EPS && Math.abs(r - 1) < EPS) || l >= r) return [CURVE[n - 1], n];
  return [slice(n, l, r), n, l, r];
}

// a line run back far before its first event overflows (or is 0 times infinity: NaN), which Phira draws off any
// screen as it does one at a million, and that keeps its baking short
const FAR = 1e6;
const bound = (v: number) => (Number.isNaN(v) ? FAR : Math.min(FAR, Math.max(-FAR, v)));

// a value written past a float's range is infinite to Phira, which draws it nowhere: this far is as much nowhere,
// and what is made of it stays a float
const LIMIT = 1e30;
const limited = (v: number) => Math.min(LIMIT, Math.max(-LIMIT, v));

// the parts a bake may add, and the steps texts or speeds may take, for each of their keys: real charts use a third
// of it at most, and however wild its curves, a chart gives as much as its keys
const SPLITS = 4096;

// `top` of each key: the latest time up to it, see cursor()
function tops<T>(ev: Omit<Key<T>, "top">[]): Channel<T> {
  let top = Number.NEGATIVE_INFINITY;
  for (const k of ev as Key<T>[]) {
    top = Math.max(top, k.t);
    k.top = top;
  }
  return ev as Channel<T>;
}

// an event list as Phira keys it (parse_events): each event's start then its end, in the chart's order, after
// `lead` held from 0 when the first starts later
function channel<T>(
  events: Ev<T>[],
  clock: Clock,
  scale: number | undefined,
  curves: Curves,
  lead?: T,
): Channel<T> {
  const value = (v: T) => (scale !== undefined ? (limited((v as number) * scale) as T) : v);
  const ev: Omit<Key<T>, "top">[] = [];
  if (lead !== undefined && beat(events[0]!.startTime) > 0) ev.push({ t: 0, v: lead });
  for (const e of events) {
    ev.push({ t: clock(e.startTime), v: value(e.start), y: tween(e, curves)[0] });
    ev.push({ t: clock(e.endTime), v: value(e.end) });
  }
  return tops(ev);
}

// an event list of extra.json as Phira keys it (ExtAnim), part c of a list value: no bezier there, easingLeft and
// easingRight aren't clamped, and `lead` is held from 0 when the first starts at another beat
function extraChannel(events: Ev<number | number[]>[], clock: Clock, c?: number, lead?: number) {
  const part = (v: number | number[]) => (c !== undefined ? (v as number[])[c]! : (v as number));
  const ev: Omit<Key, "top">[] = [];
  if (lead !== undefined && beat(events[0]!.startTime) !== 0) ev.push({ t: 0, v: lead });
  for (const e of events) {
    const n = easing(e.easingType);
    const l = e.easingLeft ?? 0;
    const r = e.easingRight ?? 1;
    const y = Math.abs(l) < EPS && Math.abs(r - 1) < EPS ? CURVE[n - 1] : slice(n, l, r);
    ev.push({ t: clock(e.startTime), v: part(e.start), y });
    ev.push({ t: clock(e.endTime), v: part(e.end) });
  }
  return tops(ev);
}

// the key Phira's cursor rests on at t as the song plays (Anim::set_time): the last one that no key up to it is
// later than t, the first when none. with `left`, as t is neared from before
function cursor(ev: Channel<unknown>, t: number, left?: boolean) {
  let lo = 0;
  let hi = ev.length - 1;
  const h = ev.hint ?? 0;
  // the key of the last call is most often the one again, or the next
  let top = ev[h]!.top;
  if (top < t || (top === t && !left)) {
    const n = ev[h + 1];
    if (!n || n.top > t || (n.top === t && left)) return h;
    lo = h + 1;
  } else hi = h - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2);
    top = ev[mid]!.top;
    if (top < t || (top === t && !left)) lo = mid;
    else hi = mid - 1;
  }
  ev.hint = lo;
  return lo;
}

// keys at t: from the one the cursor rests on to the next. before the first, its easing runs back (a line shrinking
// to a scale at beat 300 is that much larger before)
function at(ev: Channel, t: number, left?: boolean) {
  const i = cursor(ev, t, left);
  const k = ev[i]!;
  const n = ev[i + 1];
  if (!n || !k.y || n.t === k.t) return k.v;
  return k.v + (n.v - k.v) * k.y((t - k.t) / (n.t - k.t));
}

// at(), the run back before the first key bounded
function bounded(ev: Channel, t: number, left?: boolean) {
  const v = at(ev, t, left);
  return t < ev[0]!.t ? bound(v) : v;
}

function total(channels: Channel[], t: number, left?: boolean) {
  let sum = 0;
  for (const ev of channels) sum += bounded(ev, t, left);
  return sum;
}

function stamps(channels: Key<unknown>[][], times: number[]) {
  for (const ev of channels) for (const k of ev) times.push(k.t);
  return times;
}

// the height a span adds while its speed runs straight from s to e (Phira's speed_linear_tween)
function straight(s: number, e: number) {
  if (Math.abs(s - e) < EPS) return LINEAR;
  if (Math.abs(s) > Math.abs(e)) return slice(4, 0, 1 - e / s);
  return slice(5, s / e, 1);
}

// the integrals of the in easings from 0 (Phira's INT_TWEEN_FUNCTIONS)
function elastic(x: number) {
  const a = Math.log(2);
  const b = (2 * Math.PI) / 3;
  const v = (x * 10 - 10.75) * b;
  return -(2 ** (10 * x - 10) / (10 * (a * a + b * b))) * (a * Math.sin(v) - b * Math.cos(v));
}

function bounce(u: number) {
  const h = (c: number, s: number, x: number) => (7.5625 / 3) * (x - c) * (x - c) * (x - c) + s * x;
  const e1 = 1 / 2.75;
  const e2 = 2 / 2.75;
  const e3 = 2.5 / 2.75;
  const c2 = h(0, 0, e1) - h(1.5 / 2.75, 0.75, e1);
  const c3 = h(1.5 / 2.75, 0.75, e2) + c2 - h(2.25 / 2.75, 0.9375, e2);
  const c4 = h(2.25 / 2.75, 0.9375, e3) + c3 - h(2.625 / 2.75, 0.984375, e3);
  if (u < e1) return h(0, 0, u);
  if (u < e2) return h(1.5 / 2.75, 0.75, u) + c2;
  if (u < e3) return h(2.25 / 2.75, 0.9375, u) + c3;
  return h(2.625 / 2.75, 0.984375, u) + c4;
}

const AREAS: Record<string, Y> = {
  sine: (x) => x - Math.sin((x * Math.PI) / 2) * (2 / Math.PI),
  quad: (x) => (x * x * x) / 3,
  cubic: (x) => (x * x * x * x) / 4,
  quart: (x) => (x * x * x * x * x) / 5,
  quint: (x) => (x * x * x * x * x * x) / 6,
  expo: (x) => (2 ** (10 * x - 10) - 2 ** -10) / (10 * Math.log(2)),
  circ: (x) => x - 0.5 * (x * Math.sqrt(1 - x * x) + Math.asin(x)),
  back: (x) => ((2.70158 * x) / 4 - 1.70158 / 3) * x * x * x,
  elastic: (x) => elastic(x) - elastic(0),
  bounce: (x) => x - bounce(1) + bounce(1 - x),
};

// the integrals of the easings from 0 by RPE number: AREA[n - 1]
const AREA = EASES.map((name): Y => {
  const [kind, curve] = name.split("-") as [string, string];
  const f = AREAS[curve];
  if (!f) return (x) => (x * x) / 2;
  if (kind === "in") return f;
  if (kind === "out") return (x) => x + f(1 - x) - f(1);
  return (x) => (x < 0.5 ? f(2 * x) / 4 : x - 0.5 + f(2 - 2 * x) / 4);
});

// the integral from 0 of easing n from l to r played as a whole (Phira's IntClampedTween)
function sliceArea(n: number, l: number, r: number): Y {
  const from = ease(n, l);
  const to = ease(n, r);
  const base = AREA[n - 1]!(l);
  if (Math.abs(to - from) < 1e-8) return (x) => (x * x) / 2;
  return (x) => {
    const u = l + (r - l) * x;
    return (AREA[n - 1]!(u) - base - from * (u - l)) / ((r - l) * (to - from));
  };
}

// the integral from 0 of any easing, by Gauss-Legendre at 3 points (Phira's GeneralIntTween)
function gauss(y: Y): Y {
  return (x) => {
    const h = x / 2;
    return (
      h * ((5 / 9) * y(h * (1 - 0.7745967)) + (8 / 9) * y(h) + (5 / 9) * y(h * (0.7745967 + 1)))
    );
  };
}

// Phira's numeric derivative of an easing (TweenFunction::derivative)
function derivative(y: Y, x: number) {
  const l = Math.max(x - 1e-6, 1e-7);
  const r = Math.min(x + 1e-6, 1 - 1e-7);
  return r <= l ? 0 : (y(r) - y(l)) / (r - l);
}

type Rise = [y: Y | undefined, mean: number];

// the height over a span as f(x) * k + c * x scaled to reach 1, and the mean speed it gives (SpeedIntegralTween).
// nothing when that mean is no number Phira divides by
function integral(f: Y, k: number, c: number): Rise | undefined {
  const mean = f(1) * k + c;
  if (!(Math.abs(mean) >= EPS && Math.abs(mean) < Number.POSITIVE_INFINITY)) return;
  return [
    (x) => {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      const v = (f(x) * k + c * x) / mean;
      return Math.abs(v) < Number.POSITIVE_INFINITY ? v : x;
    },
    mean,
  ];
}

// the height an eased speed event adds and its mean speed (speed_segment_tween), from its speeds a to b and its
// tween(). from RPE 1.7 (`modern`) the speed eases, before it the height does, scaled to the speeds at both ends
function eased(a: number, b: number, modern: boolean, [y, n, l, r]: Tween): Rise {
  let rise: Rise | undefined;
  if (y && !modern) {
    const d0 = derivative(y, 0);
    const d = derivative(y, 1) - d0;
    if (Math.abs(d) >= 1e-8 && Math.abs(d) < Number.POSITIVE_INFINITY) {
      const k = (b - a) / d;
      rise = integral(y, k, a - k * d0);
    }
  } else if (y) {
    rise = integral(
      n === undefined ? gauss(y) : l !== undefined ? sliceArea(n, l, r!) : AREA[n - 1]!,
      b - a,
      a,
    );
  }
  return rise ?? [straight(a, b), (a + b) / 2];
}

type Anim = Omit<Key, "top">[] & { cursor: number; time: number };

// Phira's Anim as it plays: set_time moves its cursor on from where the last call left it, now() reads there
function seek(anim: Anim, t: number) {
  if (t !== anim.time) {
    let c = anim.cursor;
    while (c + 1 < anim.length && anim[c + 1]!.t <= t) c++;
    while (c > 0 && anim[c]!.t > t) c--;
    anim.cursor = c;
    anim.time = t;
  }
  const k = anim[anim.cursor]!;
  const n = anim[anim.cursor + 1];
  if (!n || !k.y) return k.v;
  return k.v + (n.v - k.v) * k.y((t - k.t) / (n.t - k.t));
}

// how far a line's notes have scrolled, as Phira makes it for most charts (parse_speed_events_legacy): each event's
// speed runs straight from start to end, the layers summed, sampled at every key and where the speed turns back
function legacyHeights(layers: Ev[][], clock: Clock, maxTime: number): Channel[] {
  let pts = [maxTime];
  const anims = layers.map((events) => {
    const a: Anim = Object.assign([], { cursor: 0, time: 0 });
    for (const e of events) {
      a.push({ t: clock(e.startTime), v: limited(e.start * SPEED), y: LINEAR });
      a.push({ t: clock(e.endTime), v: limited(e.end * SPEED) });
      pts.push(a.at(-2)!.t, a.at(-1)!.t);
    }
    return a;
  });
  if (!anims.length) return [];
  const speed = (t: number) => {
    let sum = 0;
    for (const a of anims) sum += seek(a, t);
    return sum;
  };
  const sorted = () => pts.sort((x, y) => x - y).filter((t, i, all) => t !== all[i - 1]);
  pts = sorted();
  for (let i = 0, n = pts.length; i < n - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const s = speed(a);
    const e = speed(b - 1e-4);
    if (s * e < 0) pts.push(a + (b - a) * (s / (s - e)));
  }
  pts = sorted();
  const keys: Omit<Key, "top">[] = [];
  let height = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const s = speed(a);
    const e = speed(b - 1e-4); // Phira's: the end itself would read the next event
    keys.push({ t: a, v: Math.fround(height), y: straight(s, e) });
    height += ((s + e) * (b - a)) / 2;
  }
  if (!keys.length) return [];
  keys.push({ t: maxTime, v: Math.fround(height) });
  return [tops(keys)];
}

// the same when the package asks for RPE 1.7's speeds (parse_speed_events): a layer's events in start order, one
// starting before the last's end waits for it, the speed holds between them and is 0 before the first
function easedHeights(
  layers: Ev[][],
  clock: Clock,
  maxTime: number,
  curves: Curves,
  modern: boolean,
): Channel[] {
  return layers.map((events) => {
    const order = events
      .map((e, k) => ({ e, k, at: beat(e.startTime) }))
      .sort((x, y) => (x.at !== y.at ? x.at - y.at : x.k - y.k));
    const keys: Omit<Key, "top">[] = [{ t: 0, v: 0, y: LINEAR }];
    let height = 0;
    let from = 0;
    let last = 0;
    const push = (s: number, e: number, [y, mean]: Rise) => {
      if (e - s <= EPS) return;
      const p = keys.at(-1)!;
      if (Math.abs(p.t - s) < EPS) {
        p.v = Math.fround(height);
        p.y = y;
      } else keys.push({ t: s, v: Math.fround(height), y });
      height += mean * (e - s);
    };
    for (const { e } of order) {
      const s = Math.max(clock(e.startTime), from);
      const to = Math.max(clock(e.endTime), s);
      const a = limited(e.start * SPEED);
      const b = limited(e.end * SPEED);
      push(from, s, [LINEAR, last]);
      if (to > s + EPS) {
        const n = e.easingType ?? 1;
        if (n === 0) push(s, to, [LINEAR, a]);
        else if (n > 1) push(s, to, eased(a, b, modern, tween(e, curves)));
        else if (a * b < 0) {
          const mid = s + (to - s) * (a / (a - b));
          push(s, mid, [straight(a, 0), a / 2]);
          push(mid, to, [straight(0, b), b / 2]);
        } else push(s, to, [straight(a, b), (a + b) / 2]);
      }
      from = to;
      last = b;
    }
    push(from, maxTime, [LINEAR, last]);
    if (Math.abs(keys.at(-1)!.t - maxTime) > EPS) keys.push({ t: maxTime, v: Math.fround(height) });
    return tops(keys);
  });
}

type Curve = (t: number, left?: boolean) => number[];
type Seg = { a: number; b: number; va: number[]; vb: number[]; lo: number[]; hi: number[] };

// linear segments following f within tol, merged when collinear. a `relative` tol grows with values past 1: a scale
// of billions is baked within its size, not 0.005
function bake(f: Curve, times: number[], tol: number[], relative = false): Seg[] {
  const room = (i: number, v: number) => (relative ? tol[i]! * Math.max(1, Math.abs(v)) : tol[i]!);
  // if f's values vt at t leave the line from va at a to vb at b by more than room allows
  const off = (a: number, b: number, va: number[], vb: number[], t: number, vt: number[]) => {
    for (let i = 0; i < va.length; i++) {
      const v = va[i]! + ((vb[i]! - va[i]!) * (t - a)) / (b - a);
      if (Math.abs(vt[i]! - v) > room(i, v)) return true;
    }
    return false;
  };
  times.sort((x, y) => x - y);
  const segs: Seg[] = [];
  let budget = SPLITS * times.length;
  const add = (a: number, b: number, va: number[], vb: number[]) => {
    const p = segs.at(-1);
    let fits = true;
    for (let i = 0; i < (p ? p.va.length : 0); i++) {
      const x = p!.va[i]!;
      // the slopes from x passing within room / 4 of every point the run has merged, so a long run can't drift
      const near = room(i, p!.vb[i]!) / 4;
      p!.lo[i] = Math.max(p!.lo[i]!, (p!.vb[i]! - near - x) / (p!.b - p!.a));
      p!.hi[i] = Math.min(p!.hi[i]!, (p!.vb[i]! + near - x) / (p!.b - p!.a));
      const slope = (vb[i]! - x) / (b - p!.a);
      fits &&= Math.abs(p!.vb[i]! - va[i]!) <= near && p!.lo[i]! <= slope && slope <= p!.hi[i]!;
    }
    if (p && fits) {
      p.b = b;
      p.vb = vb;
    } else {
      const lo = va.map(() => Number.NEGATIVE_INFINITY);
      segs.push({ a, b, va, vb, lo, hi: va.map(() => Number.POSITIVE_INFINITY) });
    }
  };
  // [a, b] with f's values at its ends and at m, its middle, halved until each part follows f. a part's middle is
  // one of its whole's quarters, so each part costs f two calls
  const split = (a: number, m: number, b: number, va: number[], vm: number[], vb: number[]) => {
    if (b - a > 0.002 && budget > 0) {
      const p = (a + m) / 2;
      const q = (m + b) / 2;
      const vp = f(p);
      const vq = f(q);
      if (off(a, b, va, vb, p, vp) || off(a, b, va, vb, m, vm) || off(a, b, va, vb, q, vq)) {
        budget--;
        split(a, p, m, va, vp, vm);
        split(m, q, b, vm, vq, vb);
        return;
      }
    }
    add(a, b, va, vb);
  };
  for (let i = 1; i < times.length; i++) {
    const a = times[i - 1]!;
    const b = times[i]!;
    if (a < b) split(a, (a + b) / 2, b, f(a), f((a + b) / 2), f(b, true));
  }
  // everything holds after the last key: one with no length there jumps to its value
  const last = times.at(-1)!;
  const p = segs.at(-1);
  const v = f(last);
  if (!p) return [{ a: 0, b: 1, va: v, vb: v, lo: [], hi: [] }];
  if (v.some((x, i) => Math.abs(x - p.vb[i]!) > room(i, x)))
    segs.push({ a: last, b: last, va: v, vb: v, lo: [], hi: [] });
  return segs;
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
// numbers as a json list, each divided by d
const numbers = (v: number[], d: number) => v.map((x) => g9(x / d));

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
// screen at the note's speed, which an official floor unit crosses 540 of. a fake's hits are none, so it has no hit
// tint, reach or sound. a sound the package lacks leaves the note its own
function look(n: RpeNote, sec: number, fake: boolean, has: (name: string) => boolean): RawLook {
  const tint = n.tint;
  const sound =
    n.hitsound != null
      ? (BUILTIN.get(n.hitsound) ?? (has(n.hitsound) ? n.hitsound : undefined))
      : undefined;
  return {
    ...((n.alpha ?? 255) < 255 ? { alpha: g9(Math.max(0, n.alpha!) / 255) } : {}),
    ...((n.size ?? 1) !== 1 ? { size: g9(n.size!) } : {}),
    ...((n.visibleTime ?? sec) < sec ? { visibleTime: g9(n.visibleTime!) } : {}),
    ...((n.yOffset ?? 0) !== 0 ? { yOffset: g9((n.yOffset! * n.speed) / 540) } : {}),
    ...(tint && (tint[0] !== 255 || tint[1] !== 255 || tint[2] !== 255)
      ? { tint: numbers(tint, 255) }
      : {}),
    ...(fake
      ? {}
      : {
          ...(n.tintHitEffects ? { hitTint: numbers(n.tintHitEffects, 255) } : {}),
          ...((n.judgeArea ?? 1) !== 1 ? { reach: g9(n.judgeArea!) } : {}),
          ...(sound !== undefined && sound !== OWN[n.type - 1] ? { sound } : {}),
        }),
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

// x with d decimals as Lua's "%.*f" writes it: C rounds an exact half to the even digit, toFixed away from 0
function fixed(x: number, d: number) {
  const exact = x.toFixed(d + 25);
  if (!exact.endsWith(`5${"0".repeat(24)}`)) return x.toFixed(d);
  const cut = exact.slice(0, -25).replace(/\.$/, "");
  return Number(cut.at(-1)) % 2 === 0 ? cut : x.toFixed(d);
}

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
    return fixed(a + p * (b - a), a % 1 === 0 && b % 1 === 0 ? 0 : 3);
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

// text events as the steps of what the line says, keyed as the others ("" before the first), one a tick at most
// while an event runs (fewer past SPLITS a key). the last key's text is shown as written
function says(events: Ev<string>[], clock: Clock, tick: number, curves: Curves) {
  const ev = channel(events, clock, undefined, curves, "");
  const out: { time: number; text: string }[] = [];
  let last = "";
  const say = (t: number) => {
    const i = cursor(ev, t);
    const k = ev[i]!;
    const n = ev[i + 1];
    const text = n ? typed(k.v, n.v, k.y && n.t !== k.t ? k.y((t - k.t) / (n.t - k.t)) : 0) : k.v;
    if (text !== last) out.push({ time: g9(t / tick), text });
    last = text;
  };
  const times = stamps([ev], []).sort((x, y) => x - y);
  let budget = SPLITS * times.length;
  times.forEach((a, j) => {
    const i = cursor(ev, a);
    const gap = (times[j + 1] ?? a) - a;
    const n = ev[i + 1] && ev[i]!.y && ev[i]!.v !== ev[i + 1]!.v ? Math.ceil(gap / tick) : 1;
    const m = Math.min(n, Math.max(1, budget));
    budget -= m;
    for (let k = 0; k < m; k++) say(a + k * (m < n ? gap / m : tick));
  });
  return out;
}

// a GIF's length in ms, the sum of its frames' delays (hundredths of a second), read without its pixels
function length(gif: Uint8Array) {
  const byte = (i: number) => gif[i] ?? 0;
  const colors = (packed: number) => (packed >= 128 ? 3 << ((packed % 8) + 1) : 0);
  const blocks = (i: number) => {
    while (byte(i) !== 0) i += byte(i) + 1;
    return i + 1;
  };
  let i = 13 + colors(byte(10));
  let delay = 0;
  let sum = 0;
  for (;;) {
    const b = byte(i);
    if (b === 0x21) {
      if (byte(i + 1) === 0xf9) delay = (byte(i + 4) + byte(i + 5) * 256) * 10;
      i = blocks(i + 2);
    } else if (b === 0x2c) {
      sum += delay;
      delay = 0;
      i = blocks(i + 11 + colors(byte(i + 9)));
    } else return sum;
  }
}

// how many times a GIF `long` ms long has played, as keys (parse_gif_events): from 0 it plays on, an event sets
// where it is and from its end it plays on from there. Phira wraps it to 0 at each loop's end, these count on (the
// same frame), and it holds after its loops up to 2000 s
function played(events: Ev[], clock: Clock, curves: Curves, long: number) {
  const ev: Omit<Key, "top">[] = [{ t: 0, v: 0, y: LINEAR }];
  let rep = 0;
  // the loops ending before t from rep on: a key where the first ends, rep past them, and how many. the count is
  // guessed then set to what testing one loop at a time gives
  const loops = (t: number) => {
    let n = Math.max(0, Math.ceil((t * 1000 - rep) / long));
    while (n > 0 && t <= (rep + (n - 1) * long) / 1000) n--;
    while (t > (rep + n * long) / 1000) n++;
    if (n > 0) ev.push({ t: rep / 1000, v: 1, y: LINEAR });
    rep += n * long;
    return n;
  };
  for (const e of events) {
    const s = clock(e.startTime);
    const f = clock(e.endTime);
    const n = loops(s);
    ev.push({ t: s, v: 1 - (rep - s * 1000) / long + n });
    ev.push({ t: s, v: e.start, y: tween(e, curves)[0] });
    ev.push({ t: f, v: e.end, y: LINEAR });
    // Phira's next loop in whole ms, 0 when before it (an unsigned cast)
    const x = f * 1000 + long * (1 - e.end);
    rep = x > 0 ? Math.floor(x + 0.5) : 0;
  }
  const n = loops(2000);
  if (n > 1) ev.push({ t: (rep - long) / 1000, v: n });
  return tops(ev);
}

// a control list (posControl...) as points [distance, value] in floor units, undefined at Phira's default: each
// point eases to the next by the next one's easing (parse_ctrl_events), the first run back 2 floor units before it
function control(list: Ctrl[] | null | undefined, key: string, tol: number, relative: boolean) {
  if (
    !list?.length ||
    (list.length === 2 && list[0]!.easing === 1 && Math.abs(list[0]![key]! - 1) < 1e-4)
  )
    return;
  const ev = tops(
    list.map((e, i) => {
      const n = list[i + 1];
      return { t: e.x / 540, v: e[key]!, y: n ? CURVE[easing(n.easing) - 1] : undefined };
    }),
  );
  const segs = bake(
    (d, left) => [bounded(ev, d, left)],
    stamps([ev], [ev[0]!.t - 2]),
    [tol],
    relative,
  );
  const out: [number, number][] = [];
  segs.forEach((g, i) => {
    if (i === 0 || g.va[0] !== segs[i - 1]!.vb[0]) out.push([g9(g.a), g9(g.va[0]!)]);
    if (g.b > g.a) out.push([g9(g.b), g9(g.vb[0]!)]);
  });
  return out;
}

// what Lua calls a table: a json object or list
// biome-ignore lint/suspicious/noExplicitAny: json of any shape, checked as it is read
type Json = any;
const table = (v: unknown): v is Json => typeof v === "object" && v !== null;

// what a value of extra.json is to Phira, tried in its order: 1 a number, 2 a vec2, 4 a colour (0 to 255 each)
function shape(v: unknown) {
  if (typeof v === "number") return 1;
  if (!Array.isArray(v) || !v.every((x) => typeof x === "number")) return;
  if (v.length === 2) return 2;
  if (!v.every((x) => x % 1 === 0 && x >= 0 && x <= 255)) return;
  return v.length === 4 ? 4 : undefined;
}

// extra.json's effects and videos as the chart's keys, failing where Phira does. its times are beats of its own bpm,
// in ticks here, baked up to maxTime. an effect or a video whose file the package lacks (has(name)) is left out
function extraKeys(
  text: string,
  tick: number,
  has: (name: string) => boolean,
  maxTime: number,
): [RawEffect[], RawVideo[]] {
  function invalid(): never {
    throw new Error("its extra.json is invalid");
  }
  let extra: unknown;
  try {
    extra = JSON.parse(text);
  } catch {
    invalid();
  }
  if (
    !table(extra) ||
    (typeof extra.bpm !== "number" && !table(extra.bpm)) ||
    (extra.effects != null && !table(extra.effects)) ||
    (extra.videos != null && !table(extra.videos))
  )
    invalid();
  // a time as Phira takes it: three whole numbers, the last two not below 0
  const triple = (t: Json): Beat => {
    if (!Array.isArray(t) || t.length !== 3) invalid();
    t.forEach((x, i) => {
      if (typeof x !== "number" || x % 1 !== 0 || (i > 0 && x < 0)) invalid();
    });
    return t as Beat;
  };
  // a time Phira makes NaN of (0 / 0)
  const none = (t: Beat) => t[1] === 0 && t[2] === 0;
  let bpms: RpeChart["BPMList"] = [{ startTime: [0, 0, 1], bpm: extra.bpm }];
  if (table(extra.bpm)) {
    bpms = (Array.isArray(extra.bpm) ? extra.bpm : []).map((b: unknown) => {
      if (!table(b) || typeof b.bpm !== "number" || triple(b.time)[2] === 0) invalid();
      return { startTime: b.time, bpm: b.bpm };
    });
    if (!bpms.length) invalid();
  }
  const [, clock] = newClock(bpms);
  // events of values of kind k, which Phira takes only whole. false when one is at no time: Phira's value is NaN
  // around it, so the value is left out
  const checked = (list: Json, k: number) => {
    let fine = true;
    for (const e of Array.isArray(list) ? list : []) {
      if (
        !table(e) ||
        shape(e.start) !== k ||
        shape(e.end) !== k ||
        typeof e.easingType !== "number"
      )
        invalid();
      fine &&= !none(triple(e.startTime)) && !none(triple(e.endTime));
    }
    return fine;
  };
  // the times to bake a channel at from s to f, the chart's end at most
  const within = (ev: Channel, s: number, f: number) => {
    const end = Math.max(s, Math.min(f, maxTime));
    const times = [s, end];
    for (const key of ev) if (key.t > s && key.t < end) times.push(key.t);
    return times;
  };

  // an effect's var from s to f: a fixed value or official events, undefined for none
  const variable = (v: Json, s: number, f: number) => {
    let k = shape(v);
    if (k) return k === 1 ? g9(v as number) : numbers(v as number[], k === 4 ? 255 : 1);
    if (v == null) return;
    if (!table(v)) invalid();
    if (v[0] == null || v[0] === false) return;
    if (!table(v[0])) invalid();
    k = shape(v[0].start);
    if (!k) invalid();
    // an effect that never shows has its vars checked only
    if (!(checked(v, k!) && s < f)) return;
    const list = Array.from({ length: k! }, (_, c) =>
      extraChannel(v, clock, k! > 1 ? c : undefined),
    );
    const tol = k === 4 ? 1 : 0.001;
    const segs = bake(
      (t, left) => list.map((ev) => bounded(ev, t, left)),
      within(list[0]!, s, f),
      [tol, tol, tol, tol],
      k !== 4,
    );
    if (k === 1) return official(segs, tick, pair);
    const d = k === 4 ? 255 : 1;
    return official(segs, tick, (va, vb) => ({ start: numbers(va, d), end: numbers(vb, d) }));
  };

  // the alpha or dim of a video playing from s: a number or official events, undefined at `rest`, which is held
  // before them
  const level = (v: Json, rest: number, s: number) => {
    if (v == null || v === rest) return;
    if (typeof v === "number") return g9(v);
    if (!table(v)) invalid();
    if (!(checked(v, 1) && v[0] != null && v[0] !== false && s < Number.POSITIVE_INFINITY)) return;
    const ev = extraChannel(v, clock, undefined, rest);
    const segs = bake((t, left) => [bounded(ev, t, left)], within(ev, s, maxTime), [TOL.a]);
    if (segs.some((g) => g.va[0] !== rest || g.vb[0] !== rest)) return official(segs, tick, pair);
  };

  const effects: RawEffect[] = [];
  const videos: RawVideo[] = [];
  for (const e of Array.isArray(extra.effects) ? extra.effects : []) {
    if (!table(e) || typeof e.shader !== "string") invalid();
    const s = clock(triple(e.start));
    const f = clock(triple(e.end));
    const shader: string = e.shader;
    const file = shader.startsWith("/") ? shader.slice(1) : undefined;
    if (file === undefined && !PRESETS.has(shader))
      throw new Error(`it uses the unknown shader ${shader}`);
    const vars: RawEffect["vars"] & {} = {};
    for (const name of Object.keys(table(e.vars) ? e.vars : {}).sort()) {
      const v = variable(e.vars[name], s, f);
      if (v !== undefined) vars[name] = v;
    }
    // Phira shows an effect from its start until its end: one ending first or at NaN never shows, an end at no
    // time (n / 0) is never reached
    if (s < f && (file === undefined || has(file)))
      effects.push({
        ...(file !== undefined ? { file } : { shader }),
        start: g9(s / tick),
        end: g9(Math.min(f / tick, LAST)),
        ...(e.global === true ? { global: 1 as const } : {}),
        ...(Object.keys(vars).length ? { vars } : {}),
      });
  }
  for (const v of Array.isArray(extra.videos) ? extra.videos : []) {
    const scale = table(v) && (v.scale ?? "cropCenter");
    if (
      !scale ||
      typeof v.path !== "string" ||
      (scale !== "cropCenter" && scale !== "inside" && scale !== "fit")
    )
      invalid();
    // a path from the root is the same file, as Phira reads a shader's
    const path: string = v.path.replace(/^\//, "");
    const from = clock(triple(v.time ?? [0, 0, 1]));
    const alpha = level(v.alpha, 1, from);
    const dim = level(v.dim, 0, from);
    // one starting at NaN or never doesn't play
    if (from < Number.POSITIVE_INFINITY && has(path))
      videos.push({
        file: path,
        time: g9(from / tick),
        ...(scale !== "cropCenter" ? { scale } : {}),
        ...(alpha !== undefined ? { alpha } : {}),
        ...(dim !== undefined ? { dim } : {}),
      });
  }
  return [effects, videos];
}

/**
 * the .pez a chart came in: `info` its manifest, `extra` its extra.json, file(name) a file of it, has(name) whether
 * it has one. `pec` for a PEC chart, which a site may say without a package
 */
export type Package = {
  pec?: boolean;
  info?: Record<string, unknown>;
  extra?: string;
  file?: (name: string) => Uint8Array | undefined;
  has?: (name: string) => boolean;
};

/**
 * the chart (RPE json) as an official chart with its extras, `pkg` the .pez it came in. `between` runs between
 * lines, to stop a long one
 */
export function convert(chart: RpeChart, pkg: Package = {}, between?: () => void): RawChart {
  chart.BPMList = timed(chart.BPMList);
  for (const l of chart.judgeLineList) {
    if (l.notes) l.notes = timed(l.notes);
    for (const holder of [...layersOf(l), l.extended ?? {}] as Record<
      string,
      Ev<unknown>[] | null
    >[])
      for (const key of TIMED) if (holder[key]) holder[key] = timed(holder[key]);
  }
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

  // whether the package has a file the chart names, which isn't shown without it
  const has = (name: string) => !pkg.has || pkg.has(name);

  const curves = beziers(chart);
  // Phira eases an RPE chart's speed events only when the package asks, the speed itself from RPE 1.7 on and the
  // height before
  const info = pkg.info ?? {};
  const easedSpeed = yes(info.useRpe170Speed) && !pkg.pec;
  const modern = version(chart.META.RPEVersion) >= 170;
  // Phira's end of the chart (max_time): a second past the last note, move, turn, fade, scale or text
  let maxTime = finish;
  const upto = (events?: Ev<unknown>[] | null) => {
    for (const e of events ?? []) maxTime = Math.max(maxTime, clock(e.endTime));
  };
  for (const l of lines) {
    for (const layer of layersOf(l))
      for (const key of ["alphaEvents", "moveXEvents", "moveYEvents", "rotateEvents"])
        upto(layer[key]);
    const ext = l.extended ?? {};
    upto(ext.scaleXEvents);
    upto(ext.scaleYEvents);
    upto(ext.textEvents);
  }
  maxTime += 1;
  const [effects, videos] =
    pkg.extra !== undefined ? extraKeys(pkg.extra, tick, has, maxTime) : [[], []];

  // a line's event lists of one kind, one per layer that has some
  const channels = (l: RpeLine, key: string, scale: number) =>
    layersOf(l).flatMap((layer) => {
      const events = layer[key];
      return events?.length ? [channel(events, clock, scale, curves)] : [];
    });

  const xs = lines.map((l) => channels(l, "moveXEvents", 1));
  const ys = lines.map((l) => channels(l, "moveYEvents", 1));
  // RPE turns clockwise, the official format counterclockwise
  const rot = lines.map((l) => channels(l, "rotateEvents", -1));
  const fathers = lines.map((l) => l.father ?? -1); // as Phira, a line without one has none
  // as Phira, a parent must be a line and no line may be its own parent's parent
  lines.forEach((_, i) => {
    const seen = new Set([i]);
    for (let f = fathers[i]!; f !== -1; f = fathers[f]!) {
      if (!lines[f]) throw new Error("a line's parent isn't one of its lines");
      if (seen.has(f)) throw new Error("its lines are their own parents");
      seen.add(f);
    }
  });

  // a line's angle, its parent's added when it turns with it
  const turn = (i: number, t: number, left?: boolean): number => {
    const own = total(rot[i]!, t, left);
    const father = fathers[i]!;
    return set(lines[i]!.rotateWithFather) && father >= 0 ? own + turn(father, t, left) : own;
  };

  // a line's place in RPE pixels: a child moves in its parent's rotated frame
  const place = (i: number, t: number, left?: boolean): [number, number] => {
    const x = total(xs[i]!, t, left);
    const y = total(ys[i]!, t, left);
    const father = fathers[i]!;
    if (father < 0) return [x, y];
    const [fx, fy] = place(father, t, left);
    const r = turn(father, t, left) * (Math.PI / 180);
    return [fx + x * Math.cos(r) - y * Math.sin(r), fy + x * Math.sin(r) + y * Math.cos(r)];
  };

  // when a line or one above it starts or ends a move or a turn
  const lineage = (i: number, times: number[]): number[] => {
    stamps(xs[i]!, stamps(ys[i]!, stamps(rot[i]!, times)));
    return fathers[i]! >= 0 ? lineage(fathers[i]!, times) : times;
  };

  // an extended event list as baked segments, undefined when it never leaves `rest`: a scale (rest 1), an angle (0)
  // or a colour's three values (255). `lead` is held from 0 to the first event
  const extended = (
    events: Ev[] | Ev<number[]>[] | null | undefined,
    tol: number,
    rest: number,
    lead?: number,
  ) => {
    if (!events?.length) return;
    const parts = Array.isArray(events[0]!.start) ? 3 : 1;
    const list = Array.from({ length: parts }, (_, c) =>
      channel(
        parts === 3
          ? (events as Ev<number[]>[]).map((e) => ({ ...e, start: e.start[c]!, end: e.end[c]! }))
          : (events as Ev[]),
        clock,
        1,
        curves,
        lead,
      ),
    );
    const segs = bake(
      (t, left) => list.map((ev) => bounded(ev, t, left)),
      stamps(list, [0]),
      [tol, tol, tol],
      rest === 1,
    );
    return segs.some((g) => g.va.some((x, c) => x !== rest || g.vb[c] !== rest)) ? segs : undefined;
  };

  const out: RawLine[] = [];
  const extras: RawLineExtras[] = [];
  let anyUi = false;
  lines.forEach((l, i) => {
    between?.();
    const ext = l.extended ?? {};
    // an image the package lacks or an empty text draws nothing, a text is only on a plain line, and a paint line
    // (Phira's brush) only stamps while its radius is above 0
    let texture = l.Texture !== "line.png" && set(l.Texture) ? l.Texture! : undefined;
    const lost = texture !== undefined && !has(texture);
    if (lost) texture = undefined;
    const paints = texture === undefined && !lost ? ext.paintEvents : undefined;
    let brush = paints ? extended(paints, TOL.x, -1, -1) : undefined;
    if (!brush?.some((g) => g.va[0]! > 0 || g.vb[0]! > 0)) brush = undefined;
    const blank =
      lost ||
      (paints != null && !brush) ||
      (texture === undefined && paints == null && ext.textEvents != null && !ext.textEvents[0]);
    const words =
      texture === undefined && !blank && paints == null ? (ext.textEvents ?? undefined) : undefined;
    const tint = blank ? undefined : extended(ext.colorEvents, TOL.c, 255, 255);
    const wide = blank ? undefined : extended(ext.scaleXEvents, TOL.s, 1);
    const tall = blank ? undefined : extended(ext.scaleYEvents, TOL.s, 1);
    // a GIF's frames are read where it is drawn, its length here
    const gif =
      texture !== undefined && ext.gifEvents != null && pkg.file
        ? length(pkg.file(texture)!)
        : undefined;
    const ui = set(l.attachUI);
    // the game can only draw a plain line, so such a line is hidden there and the extras say how it shows
    const drawn = texture !== undefined || words || brush || ui || tint || wide || tall;
    const alpha = channels(l, "alphaEvents", 1 / 255);
    const fades = bake(
      (t, left) => [Math.min(1, Math.max(0, total(alpha, t, left)))],
      stamps(alpha, [0]),
      [TOL.a],
    );
    let hide = hidden(
      bake((t, left) => [total(alpha, t, left) * 255], stamps(alpha, [0]), [0.5]),
      tick,
    );
    const shown = !blank && fades.some((g) => g.va[0] !== 0 || g.vb[0] !== 0);

    // the line's speed as steps whose value is Phira's height gained over them by their length, so notes are where
    // it puts them: one step where the speed holds, else 50 ms ones. past the end nothing moves
    const layers = layersOf(l).flatMap((layer) =>
      layer.speedEvents?.length ? [layer.speedEvents] : [],
    );
    const heights = easedSpeed
      ? easedHeights(layers, clock, maxTime, curves, modern)
      : legacyHeights(layers, clock, maxTime);
    const height = (t: number, left?: boolean) => {
      let sum = 0;
      for (const ev of heights) sum += at(ev, t, left);
      return sum;
    };
    const bounds = [0, maxTime];
    for (const ev of heights) for (const k of ev) if (k.t < maxTime) bounds.push(k.t);
    bounds.sort((x, y) => x - y);
    const sp: { a: number; b: number; v: number; fp: number }[] = [];
    const step = (a: number, b: number) => {
      const v = (height(b, true) - height(a)) / (b - a);
      const p = sp.at(-1);
      if (p && p.v === v) p.b = b;
      else sp.push({ a, b, v, fp: 0 });
    };
    let budget = SPLITS * bounds.length;
    for (let k = 1; k < bounds.length; k++) {
      const a = bounds[k - 1]!;
      const b = bounds[k]!;
      let steady = true;
      for (const ev of heights) {
        const j = cursor(ev, (a + b) / 2);
        steady &&= !ev[j + 1] || !ev[j]!.y || ev[j]!.y === LINEAR;
      }
      const n = steady ? 1 : Math.min(Math.ceil((b - a) / 0.05), Math.max(1, budget));
      budget -= n;
      for (let j = 0; j <= (a < b ? n - 1 : -1); j++)
        step(a + ((b - a) * j) / n, a + ((b - a) * (j + 1)) / n);
    }
    step(maxTime, maxTime + 1000);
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
      const seen = look(n, clock(n.startTime), fake, has);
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
    const notes =
      above!.length > 0 || below!.length > 0 || fakeAbove!.length > 0 || fakeBelow!.length > 0;
    if (!(notes || shown || ui)) return;
    const times = lineage(i, [0]);
    const moves = bake((t, left) => place(i, t, left), times, [TOL.x, TOL.y]);
    const turns = bake((t, left) => [turn(i, t, left)], times, [TOL.r]);
    const incline = extended(ext.inclineEvents, TOL.r, 0, 0);
    const looks: RawLineExtras["looks"] & {} = [];
    const notesAbove = written(above!, looks, 1);
    const notesBelow = written(below!, looks, 0);
    // Phira draws no note of a line standing for a part of the screen
    if (ui && notes) hide = [{ startTime: FIRST, endTime: LAST }];
    const controls: RawLineExtras["control"] & {} = {};
    for (const [list, key, name, tol, relative] of CONTROLS) {
      const points = control(l[list], key, tol, relative);
      if (points) controls[name] = points;
    }
    const frames = gif ? played(ext.gifEvents!, clock, curves, gif) : undefined;
    const more: RawLineExtras = {
      ...(fakeAbove!.length ? { fakeAbove: written(fakeAbove!) } : {}),
      ...(fakeBelow!.length ? { fakeBelow: written(fakeBelow!) } : {}),
      ...(looks.length ? { looks } : {}),
      ...(texture !== undefined ? { texture } : {}),
      ...(words ? { text: says(words, clock, tick, curves) } : {}),
      ...(brush ? { brush: official(brush, tick, pair) } : {}),
      ...(ui ? { ui: l.attachUI as UiPart } : {}),
      ...((l.zOrder ?? 0) !== 0 ? { z: g9(l.zOrder!) } : {}),
      ...(tint ? { color: official(tint, tick, rgb) } : {}),
      ...(wide ? { scaleX: official(wide, tick, pair) } : {}),
      ...(tall ? { scaleY: official(tall, tick, pair) } : {}),
      ...(drawn ? { alpha: official(fades, tick, pair) } : {}),
      ...(hide.length ? { hide } : {}),
      ...(notes && (l.isCover ?? 1) !== 1 ? { below: 1 as const } : {}),
      ...(frames
        ? {
            gif: official(
              bake((t, left) => [at(frames, t, left)], stamps([frames], [0]), [0.001]),
              tick,
              pair,
            ),
          }
        : {}),
      ...(incline ? { incline: official(incline, tick, pair) } : {}),
      ...(Object.keys(controls).length ? { control: controls } : {}),
    };
    out.push({
      bpm: g9(bpm),
      notesAbove,
      notesBelow,
      speedEvents,
      judgeLineMoveEvents: official(moves, tick, position),
      judgeLineRotateEvents: official(turns, tick, pair),
      judgeLineDisappearEvents: official(
        drawn || blank ? ZERO() : fades,
        tick,
        pair,
      ) as RawSegment[],
    });
    extras.push(more);
    anyUi ||= ui;
  });

  // the chart's own keys: its extra.json's, then its manifest's when they aren't Phira's defaults
  const dim = number(info.backgroundDim) ?? 0.6;
  const aspect = number(info.aspectRatio) ?? 16 / 9;
  const forced = yes(info.forceAspectRatio);
  const top: Omit<RawExtras, "lines"> = {
    ...(effects.length ? { effects } : {}),
    ...(videos.length ? { videos } : {}),
    ...(dim !== 0.6 ? { dim: g9(dim) } : {}),
    ...(forced || aspect < 16 / 9 - 1e-4 ? { aspect: g9(aspect) } : {}),
    ...(forced ? { forceAspect: 1 as const } : {}),
    ...(anyUi && yes(info.useAttachUiFix) ? { uiFix: 1 as const } : {}),
  };
  const any = extras.some((more) => Object.keys(more).length) || Object.keys(top).length > 0;
  return {
    formatVersion: 3,
    offset: g9(chart.META.offset / 1000),
    judgeLineList: out,
    ...(any ? { extras: { lines: extras, ...top } satisfies RawExtras } : {}),
  };
}
