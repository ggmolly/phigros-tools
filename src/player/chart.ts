/** 1 = tap, 2 = drag, 3 = hold, 4 = flick */
export type NoteType = 1 | 2 | 3 | 4;

// a linear segment from value a (and a2, for moves' y) at s seconds to b (b2) at e seconds
export type Segment = { s: number; e: number; a: number; b: number; a2: number; b2: number };
type SpeedSegment = { s: number; e: number; v: number; fp: number };

export type Note = {
  type: NoteType;
  sec: number;
  holdSec: number;
  x: number;
  speed: number;
  fp: number;
  above: boolean;
  multi: boolean;
  /** never judged: it leaves at its time without a hit */
  fake?: true;
} & RawLook;

export type Line = {
  bpm: number;
  speed: SpeedSegment[];
  move: Segment[];
  rotate: Segment[];
  alpha: Segment[];
  /** the real notes as the chart lists them (above then below), then the fakes */
  notes: Note[];
  /** lines are drawn from the lowest to the highest */
  z: number;
  drawn?: Drawn;
  /** seconds its notes aren't drawn */
  hide?: { s: number; e: number }[];
  /** its notes are drawn behind it too, and its fakes go on past it */
  below?: true;
  /** its tilt in degrees */
  incline?: Segment[];
  control?: RawLineExtras["control"];
};

/** a line the extras draw in place of the plain one: an image, a text, a part of the HUD, or the line tinted or
 * sized. times are seconds, a size is 1 without events */
export type Drawn = {
  texture?: string;
  text?: { sec: number; text: string }[];
  /** Phira's brush: the radius, in Re:PhiEdit's pixels, of the disc stamped where the line stands each frame */
  brush?: Segment[];
  ui?: UiPart;
  alpha: Segment[];
  color?: Tween[];
  scaleX?: Segment[];
  scaleY?: Segment[];
  /** how many times its GIF `texture` played */
  gif?: Segment[];
};

// a segment of a list of numbers (a colour, a shader's vector)
export type Tween = { s: number; e: number; a: number[]; b: number[] };

/** a shader pass from `s` to `e` seconds, `vars` naming its uniforms */
export type Effect = {
  shader?: string;
  file?: string;
  s: number;
  e: number;
  global: boolean;
  vars: [string, Tween[]][];
};

export type Video = {
  file: string;
  s: number;
  scale?: "inside" | "fit";
  alpha: Segment[];
  dim: Segment[];
};

export type Chart = {
  lines: Line[];
  /** the lines in the order they are drawn */
  order: Line[];
  duration: number;
  noteCount: number;
  offset: number;
  // sorted, a hold at its release: the combo at t is how many are <= t
  judged: number[];
  hits: { sec: number; type: NoteType; sound?: string }[];
  blocks: RawBlockArea[];
  effects?: Effect[];
  videos?: Video[];
  /** how dark the background is in the box, once the chart has one, a dim, or effects drawing its background */
  dim?: number;
  aspect?: number;
  forceAspect?: true;
  uiFix?: true;
  /** the line each part of the HUD stands for, the last naming it */
  ui?: Partial<Record<UiPart, Line>>;
};

export type RawSegment = {
  startTime: number;
  endTime: number;
  start: number;
  end: number;
  start2?: number;
  end2?: number;
};
export type RawNote = {
  type: NoteType;
  time: number;
  positionX: number;
  holdTime: number;
  speed: number;
  floorPosition: number;
};
export type RawLine = {
  bpm: number;
  notesAbove: RawNote[];
  notesBelow: RawNote[];
  speedEvents: { startTime: number; endTime: number; value: number; floorPosition?: number }[];
  judgeLineMoveEvents: RawSegment[];
  judgeLineRotateEvents: RawSegment[];
  judgeLineDisappearEvents: RawSegment[];
};
type Vec = { x: number; y: number };
export type RawBlockArea = {
  topRightPercentage: Vec;
  bottomLeftPercentage: Vec;
  appearTime: number;
  enableTime: number;
  disableTime: number;
  disappearTime: number;
  isSubtract: boolean;
  rotateEvents: { anchor: Vec; time: number; easeType: number; rotation: number }[];
  moveEvents: { endPosition: Vec; time: number; easeTypeX: number; easeTypeY: number }[];
  scaleEvents: { anchor: Vec; time: number; easeTypeX: number; easeTypeY: number; scale: Vec }[];
};
/** how a note looks when it isn't the default: alpha 0 to 1, `size` times its width, shown from `visibleTime`
 * seconds before its time only, `yOffset` floor units further from its line, `tint` and `hitTint` (its hit
 * effects') as [r, g, b] 0 to 1. a real note's `reach` divides a touch's distance to it, `sound` is its hit's:
 * "tap", "drag", "flick" or a file of the chart */
export type RawLook = {
  alpha?: number;
  size?: number;
  visibleTime?: number;
  yOffset?: number;
  tint?: number[];
  hitTint?: number[];
  reach?: number;
  sound?: string;
};
type RawTint = { startTime: number; endTime: number; start: number[]; end: number[] };
/** a number that may change: itself, or official events of it */
type RawValue = number | RawSegment[];
/** [distance to the line in floor units, value] points, linear between them and held past both ends */
type RawCurve = [number, number][];
export type UiPart = "pause" | "combonumber" | "combo" | "score" | "bar" | "name" | "level";
/** what the official format can't say of a line. `looks` name a note by its place in `notesAbove` or
 * `notesBelow` as written. a line with an `alpha` here is drawn by these keys, its official alpha is 0 */
export type RawLineExtras = {
  fakeAbove?: (RawNote & RawLook)[];
  fakeBelow?: (RawNote & RawLook)[];
  looks?: (RawLook & { above: 0 | 1; i: number })[];
  texture?: string;
  text?: { time: number; text: string }[];
  /** the radius of the disc Phira's brush stamps where the line stands each frame, kept until it's 0 or below */
  brush?: RawSegment[];
  ui?: UiPart;
  z?: number;
  alpha?: RawSegment[];
  color?: RawTint[];
  scaleX?: RawSegment[];
  scaleY?: RawSegment[];
  hide?: { startTime: number; endTime: number }[];
  /** 1: its notes are drawn behind it too */
  below?: 1;
  /** how many times its GIF `texture` has played */
  gif?: RawSegment[];
  /** its tilt in degrees: a note's x is multiplied by 1 - 1.5 * sin(tilt) * its distance (not a hold's) */
  incline?: RawSegment[];
  /** what a note's alpha, size, x and speed are multiplied by at its distance to the line */
  control?: { alpha?: RawCurve; size?: RawCurve; x?: RawCurve; speed?: RawCurve };
};
/** a full-screen shader pass from `start` to `end`: a preset of Phira's (`shader`) or a GLSL file of the chart */
export type RawEffect = {
  shader?: string;
  file?: string;
  start: number;
  end: number;
  global?: 1;
  vars?: Record<string, number | number[] | RawSegment[] | RawTint[]>;
};
/** a video under the lines from `time`, cropped to fill without a `scale` */
export type RawVideo = {
  file: string;
  time: number;
  scale?: "inside" | "fit";
  alpha?: RawValue;
  dim?: RawValue;
};
/** one entry per line of `judgeLineList`, times in the line's ticks like the chart's own, which every line of a
 * chart with the keys past `lines` shares */
export type RawExtras = {
  lines: RawLineExtras[];
  effects?: RawEffect[];
  videos?: RawVideo[];
  /** how dark the background is, 0.6 when absent */
  dim?: number;
  /** the play area's width over height, with `forceAspect` even when the screen is narrower */
  aspect?: number;
  forceAspect?: 1;
  /** a line's part of the screen scales about the point it turns about */
  uiFix?: 1;
};
export type RawChart = {
  formatVersion: number;
  offset: number;
  judgeLineList: RawLine[];
  blockAreaList?: RawBlockArea[];
  extras?: RawExtras;
};

// chart times count 32nds of a beat at a line's BPM, which every line of a chart with keys past `lines` shares
const secondsAt = (bpm: number) => (time: number) => (time * 1.875) / bpm;

const segmentsOf = (list: RawSegment[], sec: (time: number) => number): Segment[] =>
  list.map((ev) => ({
    s: sec(ev.startTime),
    e: sec(ev.endTime),
    a: ev.start,
    b: ev.end,
    a2: ev.start2 ?? 0,
    b2: ev.end2 ?? 0,
  }));

type RawShift = {
  startTime: number;
  endTime: number;
  start: number | number[];
  end: number | number[];
};
const listOf = (v: number | number[]) => (typeof v === "number" ? [v] : v);
const tweensOf = (list: RawShift[], sec: (time: number) => number): Tween[] =>
  list.map((ev) => ({
    s: sec(ev.startTime),
    e: sec(ev.endTime),
    a: listOf(ev.start),
    b: listOf(ev.end),
  }));
// a value held from the start
const steady = <T extends number | number[]>(v: T) => ({
  startTime: 0,
  endTime: 0,
  start: v,
  end: v,
});

export function parseChart(raw: RawChart): Chart {
  const { formatVersion } = raw;
  if (formatVersion !== 1 && formatVersion !== 3)
    throw new Error(`Unsupported chart format ${formatVersion}`);
  const lines = raw.judgeLineList.map((line, index): Line => {
    const extra = raw.extras?.lines[index] ?? {};
    const sec = secondsAt(line.bpm);
    const segments = (list: RawSegment[]) => segmentsOf(list, sec);
    // format 1 packs a move's x and y into one number: x.880.1000 + y.520
    const unpack = (v: number) => [Math.floor(v / 1000) / 880, (v % 1000) / 520] as const;
    const moves = (list: RawSegment[]) =>
      formatVersion === 3
        ? segments(list)
        : segments(list).map((segment) => {
            const [a, a2] = unpack(segment.a);
            const [b, b2] = unpack(segment.b);
            return { ...segment, a, b, a2, b2 };
          });
    // a chart of the 2.x format brings each speed event's floor position, which its notes were placed with: those are
    // kept. the others carry none: the speed is integrated from t = 0
    const own = line.speedEvents.some((ev, k) => k > 0 && ev.floorPosition);
    let fp = 0;
    let prev: SpeedSegment | undefined;
    const speed = line.speedEvents.map((ev) => {
      const s = Math.max(0, sec(ev.startTime));
      if (own) fp = (ev.floorPosition ?? 0) + (s - sec(ev.startTime)) * ev.value;
      else if (prev) fp += (s - prev.s) * prev.v;
      prev = { s, e: sec(ev.endTime), v: ev.value, fp };
      return prev;
    });
    const notes = (list: (RawNote & RawLook)[] = [], above: boolean, fake?: true) =>
      list.map(
        ({ type, time, holdTime, positionX, speed, floorPosition, ...look }): Note => ({
          type,
          sec: sec(time),
          holdSec: sec(holdTime),
          x: positionX,
          speed,
          fp: floorPosition,
          above,
          multi: false,
          ...look,
          ...(fake && { fake }),
        }),
      );
    const sides = [notes(line.notesBelow, false), notes(line.notesAbove, true)];
    for (const { above, i, ...look } of extra.looks ?? []) Object.assign(sides[above]![i]!, look);
    return {
      bpm: line.bpm,
      speed,
      move: moves(line.judgeLineMoveEvents),
      rotate: segments(line.judgeLineRotateEvents),
      alpha: segments(line.judgeLineDisappearEvents),
      notes: [
        ...sides[1]!,
        ...sides[0]!,
        ...notes(extra.fakeAbove, true, true),
        ...notes(extra.fakeBelow, false, true),
      ],
      z: extra.z ?? 0,
      ...(extra.hide && {
        hide: extra.hide.map(({ startTime, endTime }) => ({ s: sec(startTime), e: sec(endTime) })),
      }),
      ...(extra.below && { below: true as const }),
      ...(extra.incline && { incline: segments(extra.incline) }),
      ...(extra.control && { control: extra.control }),
      ...(extra.alpha && {
        drawn: {
          texture: extra.texture,
          text: extra.text?.map(({ time, text }) => ({ sec: sec(time), text })),
          brush: extra.brush && segments(extra.brush),
          ui: extra.ui,
          alpha: segments(extra.alpha),
          color: extra.color && tweensOf(extra.color, sec),
          scaleX: extra.scaleX && segments(extra.scaleX),
          scaleY: extra.scaleY && segments(extra.scaleY),
          gif: extra.gif && segments(extra.gif),
        },
      }),
    };
  });
  const shown = lines.flatMap((line) => line.notes);
  const perMs = new Map<number, number>();
  const ms = (n: Note) => Math.round(n.sec * 1000);
  for (const n of shown) perMs.set(ms(n), (perMs.get(ms(n)) ?? 0) + 1);
  for (const n of shown) n.multi = perMs.get(ms(n))! > 1;
  const all = shown.filter((n) => !n.fake);
  const judged = all.map((n) => n.sec + n.holdSec).sort((a, b) => a - b);
  const x = raw.extras;
  const sec = secondsAt(raw.judgeLineList[0]?.bpm ?? 1);
  const valued = (v: RawValue | undefined, fallback: number) =>
    segmentsOf(typeof v === "object" ? v : [steady(v ?? fallback)], sec);
  const ui: Chart["ui"] = {};
  for (const line of lines) if (line.drawn?.ui) ui[line.drawn.ui] = line;
  return {
    lines,
    order: lines.toSorted((a, b) => a.z - b.z),
    duration: (judged.at(-1) ?? 0) + 1,
    noteCount: all.length,
    offset: raw.offset,
    judged,
    hits: all
      .map(({ sec, type, sound }) => ({ sec, type, ...(sound && { sound }) }))
      .sort((a, b) => a.sec - b.sec),
    blocks: raw.blockAreaList ?? [],
    ...(x?.effects && {
      effects: x.effects.map((effect) => ({
        shader: effect.shader,
        file: effect.file,
        s: sec(effect.start),
        e: sec(effect.end),
        global: effect.global === 1,
        vars: Object.entries(effect.vars ?? {}).map(([name, v]): [string, Tween[]] => [
          name,
          tweensOf(
            typeof v === "number" || typeof v[0] === "number"
              ? [steady(v as number | number[])]
              : (v as RawShift[]),
            sec,
          ),
        ]),
      })),
    }),
    ...(x?.videos && {
      videos: x.videos.map((video) => ({
        file: video.file,
        s: sec(video.time),
        scale: video.scale,
        alpha: valued(video.alpha, 1),
        dim: valued(video.dim, 0),
      })),
    }),
    // the background is dimmed in the box only once the chart says how, or its effects read it
    ...((x?.dim ?? x?.aspect ?? x?.effects) !== undefined && { dim: x?.dim ?? 0.6 }),
    ...(x?.aspect && { aspect: x.aspect }),
    ...(x?.forceAspect && { forceAspect: true as const }),
    ...(x?.uiFix && { uiFix: true as const }),
    ...(lines.some((line) => line.drawn?.ui) && { ui }),
  };
}

// the first segment ending at or after t, else the last
export function segmentAt<T extends { e: number }>(list: T[], t: number): T | undefined {
  let lo = 0;
  let hi = list.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]!.e < t) lo = mid + 1;
    else hi = mid;
  }
  return list[lo];
}

// how far t is through a segment, 0 to 1
export const progress = ({ s, e }: { s: number; e: number }, t: number) =>
  e > s ? Math.min(1, Math.max(0, (t - s) / (e - s))) : 1;

export function valueAt(segment: Segment | undefined, t: number, second = false) {
  if (!segment) return 0;
  const k = progress(segment, t);
  return second
    ? segment.a2 + (segment.b2 - segment.a2) * k
    : segment.a + (segment.b - segment.a) * k;
}

// x and y are fractions of the screen, y down
export function linePose(line: Line, t: number) {
  const move = segmentAt(line.move, t);
  const r = (-valueAt(segmentAt(line.rotate, t), t) * Math.PI) / 180;
  return {
    x: valueAt(move, t),
    y: 1 - valueAt(move, t, true),
    cos: Math.cos(r),
    sin: Math.sin(r),
  };
}

export function lineFloor(line: Line, t: number) {
  const segment = segmentAt(line.speed, t);
  return segment ? segment.fp + (t - segment.s) * segment.v : 0;
}

export function countUpTo<T>(list: T[], t: number, time: (entry: T) => number) {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (time(list[mid]!) <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

const distance = (point: [number, number]) => point[0];
// a control list at distance d: linear between its points, held past both ends
export function curveAt(points: [number, number][], d: number) {
  const i = countUpTo(points, d, distance);
  if (i === 0 || i === points.length) return points[Math.min(i, points.length - 1)]![1];
  const [d0, v0] = points[i - 1]!;
  const [d1, v1] = points[i]!;
  return v0 + ((v1 - v0) * (d - d0)) / (d1 - d0);
}
