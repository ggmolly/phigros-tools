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
};

/** a line the extras draw in place of the plain one: an image, a text, a part of the HUD, or the line tinted or
 * sized. times are seconds, a size is 1 without events */
export type Drawn = {
  texture?: string;
  text?: { sec: number; text: string }[];
  ui?: UiPart;
  alpha: Segment[];
  color?: { s: number; e: number; a: number[]; b: number[] }[];
  scaleX?: Segment[];
  scaleY?: Segment[];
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
  hits: { sec: number; type: NoteType }[];
  blocks: RawBlockArea[];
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
 * seconds before its time only, `yOffset` floor units further from its line */
export type RawLook = { alpha?: number; size?: number; visibleTime?: number; yOffset?: number };
type RawTint = { startTime: number; endTime: number; start: number[]; end: number[] };
export type UiPart = "pause" | "combonumber" | "combo" | "score" | "bar" | "name" | "level";
/** what the official format can't say of a line. `looks` name a note by its place in `notesAbove` or
 * `notesBelow` as written. a line with an `alpha` here is drawn by these keys, its official alpha is 0 */
export type RawLineExtras = {
  fakeAbove?: (RawNote & RawLook)[];
  fakeBelow?: (RawNote & RawLook)[];
  looks?: (RawLook & { above: 0 | 1; i: number })[];
  texture?: string;
  text?: { time: number; text: string }[];
  ui?: UiPart;
  z?: number;
  alpha?: RawSegment[];
  color?: RawTint[];
  scaleX?: RawSegment[];
  scaleY?: RawSegment[];
  hide?: { startTime: number; endTime: number }[];
};
/** one entry per line of `judgeLineList`, times in the line's ticks like the chart's own */
export type RawExtras = { lines: RawLineExtras[] };
export type RawChart = {
  formatVersion: number;
  offset: number;
  judgeLineList: RawLine[];
  blockAreaList?: RawBlockArea[];
  extras?: RawExtras;
};

export function parseChart(raw: RawChart): Chart {
  const { formatVersion } = raw;
  if (formatVersion !== 1 && formatVersion !== 3)
    throw new Error(`Unsupported chart format ${formatVersion}`);
  const lines = raw.judgeLineList.map((line, index): Line => {
    const extra = raw.extras?.lines[index] ?? {};
    // chart times count 32nds of a beat at the line's BPM
    const sec = (time: number) => (time * 1.875) / line.bpm;
    const segments = (list: RawSegment[]) =>
      list.map((ev) => ({
        s: sec(ev.startTime),
        e: sec(ev.endTime),
        a: ev.start,
        b: ev.end,
        a2: ev.start2 ?? 0,
        b2: ev.end2 ?? 0,
      }));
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
      ...(extra.alpha && {
        drawn: {
          texture: extra.texture,
          text: extra.text?.map(({ time, text }) => ({ sec: sec(time), text })),
          ui: extra.ui,
          alpha: segments(extra.alpha),
          color: extra.color?.map((ev) => ({
            s: sec(ev.startTime),
            e: sec(ev.endTime),
            a: ev.start,
            b: ev.end,
          })),
          scaleX: extra.scaleX && segments(extra.scaleX),
          scaleY: extra.scaleY && segments(extra.scaleY),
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
  return {
    lines,
    order: lines.toSorted((a, b) => a.z - b.z),
    duration: (judged.at(-1) ?? 0) + 1,
    noteCount: all.length,
    offset: raw.offset,
    judged,
    hits: all.map(({ sec, type }) => ({ sec, type })).sort((a, b) => a.sec - b.sec),
    blocks: raw.blockAreaList ?? [],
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

export function valueAt(segment: Segment | undefined, t: number, second = false) {
  if (!segment) return 0;
  const { s, e } = segment;
  const k = e > s ? Math.min(1, Math.max(0, (t - s) / (e - s))) : 1;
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
