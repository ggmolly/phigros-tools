import {
  type NoteType,
  type RawBlockArea,
  type RawChart,
  type RawCurve,
  type RawLook,
  type RawNote,
  type RawSegment,
  type RawValue,
  chart as tracks,
  type UiPart,
} from "../coo";

type Track = tracks.Track;
type Curve = tracks.Curve;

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

/** a line's tracks are sampled at its ticks (`ticksOf`), its notes are in seconds */
export type Line = {
  bpm: number;
  /** its moves, rotations and alpha, for `linePose` */
  pose: tracks.Line;
  speed: tracks.SpeedTrack;
  /** the real notes as the chart lists them (above then below), then the fakes */
  notes: Note[];
  /** lines are drawn from the lowest to the highest */
  z: number;
  drawn?: Drawn;
  /** spans its notes aren't drawn */
  hide?: Track;
  /** its notes are drawn behind it too, and its fakes go on past it */
  below?: true;
  /** its tilt in degrees */
  incline?: Track;
  control?: Partial<Record<"alpha" | "size" | "x" | "speed", Curve>>;
};

/** a line the extras draw in place of the plain one: an image, a text, a part of the HUD, or the line tinted or
 * sized. a size is 1 without a track */
export type Drawn = {
  texture?: string;
  text?: { time: number; text: string }[];
  /** Phira's brush: the radius, in Re:PhiEdit's pixels, of the disc stamped where the line stands each frame */
  brush?: Track;
  ui?: UiPart;
  alpha: Track;
  /** red, green and blue, 0 to 1 */
  color?: Uint32Array;
  scaleX?: Track;
  scaleY?: Track;
  /** how many times its GIF `texture` played */
  gif?: Track;
};

/** a shader pass from `start` to `end` in the chart's ticks, `vars` naming its uniforms, a track per component */
export type Effect = {
  shader?: string;
  file?: string;
  start: number;
  end: number;
  global: boolean;
  vars: [string, Uint32Array][];
};

/** a video from `s` seconds, its alpha and dim at the chart's ticks */
export type Video = {
  file: string;
  s: number;
  scale?: "inside" | "fit";
  alpha: Track;
  dim: Track;
};

export type Chart = {
  lines: Line[];
  /** the lines in the order they are drawn */
  order: Line[];
  /** the first line's, whose ticks the chart-wide keys (effects, videos) share */
  bpm: number;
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
  /** coo's, freed with the chart */
  handles: number[];
};

// chart times count 32nds of a beat at a line's BPM
export const ticksOf = (bpm: number, t: number) => (t * bpm) / 1.875;

type RawShift = {
  startTime: number;
  endTime: number;
  start: number | number[];
  end: number | number[];
};
const listOf = (v: number | number[]) => (typeof v === "number" ? [v] : v);
// a value held from the start
const steady = <T extends number | number[]>(v: T) => ({
  startTime: 0,
  endTime: 0,
  start: v,
  end: v,
});

// a chart dropped without `freeChart` frees its handles once collected
const collected = new FinalizationRegistry<number[]>((handles) => tracks.freeChart(handles));

/** `fan` for a fan chart or the editor's, not the game's own, which the custom chapters' are too */
export function parseChart(raw: RawChart, fan = false): Chart {
  const { formatVersion } = raw;
  if (formatVersion !== 1 && formatVersion !== 3)
    throw new Error(`Unsupported chart format ${formatVersion}`);
  // the game sums a line's scroll in floats and its own charts' notes were placed on those sums, a fan chart's on
  // doubles: the other kind drifts and hides notes resting on a line
  const round = fan ? Number : Math.fround;
  const handles: number[] = [];
  const own = <T extends number>(made: T) => {
    handles.push(made);
    return made;
  };
  // 4 numbers per segment, as coo's tracks take them
  const segments = (list: RawSegment[]) =>
    Float64Array.from(list.flatMap((ev) => [ev.startTime, ev.endTime, ev.start, ev.end]));
  const track = (list: RawSegment[]) => own(tracks.track(segments(list)));
  // one track per number of a list's values (a colour, a shader's vector)
  const tracksOf = (list: RawShift[]) =>
    Uint32Array.from(listOf(list[0]?.start ?? []), (_, k) =>
      own(
        tracks.track(
          Float64Array.from(
            list.flatMap((ev) => [
              ev.startTime,
              ev.endTime,
              listOf(ev.start)[k]!,
              listOf(ev.end)[k]!,
            ]),
          ),
        ),
      ),
    );
  const curve = (points: RawCurve | undefined) =>
    points && own(tracks.points(Float64Array.from(points.flat())));

  const lines = raw.judgeLineList.map((line, index): Line => {
    const extra = raw.extras?.lines[index] ?? {};
    const { bpm } = line;
    const sec = (time: number) => (time * 1.875) / bpm;
    // format 1 packs a move's x and y into one number: x.880.1000 + y.520
    const unpack = (v: number) => [Math.floor(v / 1000) / 880, (v % 1000) / 520] as const;
    const move = line.judgeLineMoveEvents.flatMap((ev) => {
      if (formatVersion === 3)
        return [ev.startTime, ev.endTime, ev.start, ev.end, ev.start2 ?? 0, ev.end2 ?? 0];
      const [a, a2] = unpack(ev.start);
      const [b, b2] = unpack(ev.end);
      return [ev.startTime, ev.endTime, a, b, a2, b2];
    });
    const pose = own(
      tracks.tween(
        Float64Array.from(move),
        segments(line.judgeLineRotateEvents),
        segments(line.judgeLineDisappearEvents),
      ),
    );
    // a chart of the 2.x format brings each speed event's floor position, which its notes were placed with: those are
    // kept. the others carry none: the speed is integrated from t = 0
    const kept = line.speedEvents.some((ev, k) => k > 0 && ev.floorPosition);
    const speed: number[] = [];
    let [fp, from, pace] = [0, 0, 0];
    for (const ev of line.speedEvents) {
      const s = Math.max(0, ev.startTime);
      if (kept) fp = (ev.floorPosition ?? 0) + sec(s - ev.startTime) * ev.value;
      else fp = round(fp + round(round(round((s - from) * 1.875) / bpm) * pace));
      [from, pace] = [s, ev.value];
      speed.push(s, ev.endTime, ev.value, ticksOf(bpm, fp));
    }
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
    const control = extra.control;
    return {
      bpm,
      pose,
      speed: own(tracks.speedTrack(Float64Array.from(speed))),
      notes: [
        ...sides[1]!,
        ...sides[0]!,
        ...notes(extra.fakeAbove, true, true),
        ...notes(extra.fakeBelow, false, true),
      ],
      z: extra.z ?? 0,
      ...(extra.hide && {
        hide: track(extra.hide.map((span) => ({ ...span, start: 0, end: 0 }))),
      }),
      ...(extra.below && { below: true as const }),
      ...(extra.incline && { incline: track(extra.incline) }),
      ...(control && {
        control: {
          alpha: curve(control.alpha),
          size: curve(control.size),
          x: curve(control.x),
          speed: curve(control.speed),
        },
      }),
      ...(extra.alpha && {
        drawn: {
          texture: extra.texture,
          text: extra.text,
          brush: extra.brush && track(extra.brush),
          ui: extra.ui,
          alpha: track(extra.alpha),
          color: extra.color && tracksOf(extra.color),
          scaleX: extra.scaleX && track(extra.scaleX),
          scaleY: extra.scaleY && track(extra.scaleY),
          gif: extra.gif && track(extra.gif),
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
  const bpm = raw.judgeLineList[0]?.bpm ?? 1;
  const valued = (v: RawValue | undefined, fallback: number) =>
    track(typeof v === "object" ? v : [steady(v ?? fallback)]);
  const ui: Chart["ui"] = {};
  for (const line of lines) if (line.drawn?.ui) ui[line.drawn.ui] = line;
  const chart: Chart = {
    lines,
    order: lines.toSorted((a, b) => a.z - b.z),
    bpm,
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
        start: effect.start,
        end: effect.end,
        global: effect.global === 1,
        vars: Object.entries(effect.vars ?? {}).map(([name, v]): [string, Uint32Array] => [
          name,
          tracksOf(
            typeof v === "number" || typeof v[0] === "number"
              ? [steady(v as number | number[])]
              : (v as RawShift[]),
          ),
        ]),
      })),
    }),
    ...(x?.videos && {
      videos: x.videos.map((video) => ({
        file: video.file,
        s: (video.time * 1.875) / bpm,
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
    handles,
  };
  collected.register(chart, handles, chart);
  return chart;
}

/** frees a chart's handles now rather than once it's collected, for loops over many charts */
export function freeChart(chart: Chart) {
  if (collected.unregister(chart)) tracks.freeChart(chart.handles);
}

/** a track's value at t, `absent` without the track, 0 for one without segments */
export const trackAt = (track: Track | undefined, t: number, absent = 1) =>
  track === undefined ? absent : (tracks.valueAt(track, t) ?? 0);

const posed = new Float64Array(4);

// x and y are fractions of the screen, y down. t in seconds
export function linePose(line: Line, t: number) {
  tracks.pose(line.pose, ticksOf(line.bpm, t), posed);
  const [x, y, r, alpha] = posed;
  return { x: x!, y: y!, cos: Math.cos(r!), sin: Math.sin(r!), alpha: alpha! };
}

// the floor position at t seconds, in the notes' unit
export const lineFloor = (line: Line, t: number) =>
  (tracks.floorAt(line.speed, ticksOf(line.bpm, t)) * 1.875) / line.bpm;

// the speed event's value at t seconds, 0 without events
export const lineSpeed = (line: Line, t: number) =>
  tracks.speedAt(line.speed, ticksOf(line.bpm, t));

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
