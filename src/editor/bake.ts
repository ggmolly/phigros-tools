import type { RawChart, RawLine, RawNote } from "../player/chart";
import { ease } from "./ease";
import { BLANK, type Bpm, type Ev, type Line, type Project, TPB, type Track } from "./project";
import { round, secOf, tempo } from "./time";

const f = Math.fround;
// every list runs from FIRST to LAST: the game crashes on an empty list or past the last end
const FIRST = -999999;
const LAST = 1000000000;

/** an event in official ticks */
type Knot = { s: number; e: number; from: number; to: number; ease: number };
type Span = { s: number; e: number; a: number[]; b: number[] };

const value = (p: Knot, k: number) =>
  k >= p.e ? p.to : p.from + (p.to - p.from) * ease(p.ease, (k - p.s) / (p.e - p.s));
const same = (x: number[], y: number[]) => x.every((v, j) => v === y[j]);

/**
 * cuts [first, LAST] at every event start and end of the tracks, and every tick where one bends
 * (eases, or changes at all with `steps`); a span holds the values at its ends, or at its middle with `steps`
 */
function spans(tracks: Knot[][], steps: boolean, first = FIRST): Span[] {
  const ks = tracks.flat().flatMap((p) => [p.s, p.e]);
  const bounds = [first, ...new Set(ks.filter((k) => k > first && k < LAST)), LAST].sort(
    (a, b) => a - b,
  );
  const at = tracks.map(() => 0);
  const out: Span[] = [];
  for (let i = 0; i + 1 < bounds.length; i++) {
    const k0 = bounds[i]!;
    const k1 = bounds[i + 1]!;
    // each track's event: the last started at or before k0 (later wins)
    const ps = tracks.map((t, j) => {
      while (at[j]! + 1 < t.length && t[at[j]! + 1]!.s <= k0) at[j]!++;
      return t[at[j]!]!;
    });
    const bends = ps.some((p) => p.e > k0 && p.from !== p.to && (steps || p.ease !== 1));
    for (let s = k0; s < k1; ) {
      const e = bends ? Math.min(s + 1, k1) : k1;
      const a = ps.map((p) => f(value(p, steps ? (s + e) / 2 : s)));
      const b = steps ? a : ps.map((p) => f(value(p, e)));
      const prev = out.at(-1);
      if (prev && same(prev.a, prev.b) && same(prev.b, a) && same(a, b)) prev.e = e;
      else out.push({ s, e, a, b });
      s = e;
    }
  }
  return out;
}

const cache = new WeakMap<Line, { bpm: Bpm[]; base: number; raw: RawLine }>();

/** the BPM lasting longest between tick 0 and the last note's end */
export function baseBpm(project: Project) {
  const marks = tempo(project.bpm);
  if (marks.length === 1) return marks[0]!.bpm;
  let end = 0;
  for (const line of project.lines)
    for (const n of line.notes) end = Math.max(end, n.beat + n.hold);
  const spent = new Map<number, number>();
  marks.forEach((k, i) => {
    const span = Math.min(end, marks[i + 1]?.tick ?? end) - Math.max(0, k.tick);
    if (span > 0) spent.set(k.bpm, (spent.get(k.bpm) ?? 0) + (span * 60) / (TPB * k.bpm));
  });
  let best = marks[0]!.bpm;
  for (const k of marks) if ((spent.get(k.bpm) ?? 0) > (spent.get(best) ?? 0)) best = k.bpm;
  return best;
}

/**
 * a tick in official time, the nearest 1/32 beat at `base` BPM. every line takes that BPM: the game bursts a held
 * note every half beat of its line's, so a faster one for a finer grid would shower its holds with bursts
 */
export function officialClock(bpm: Bpm[], base: number) {
  const marks = tempo(bpm);
  return (tick: number) =>
    round(marks.length === 1 ? tick / 315 : (secOf(marks, tick) * base) / 1.875);
}

/** one line in the official format, at `base` BPM */
export function bakeLine(line: Line, bpm: Bpm[], base: number): RawLine {
  const hit = cache.get(line);
  if (hit && hit.bpm === bpm && hit.base === base) return hit.raw;
  const ot = officialClock(bpm, base);
  const knots = (track: Track) => {
    const evs = line[track];
    const lead = evs[0]?.from ?? BLANK[track];
    return [
      { s: -Infinity, e: -Infinity, from: lead, to: lead, ease: 1 },
      ...evs.map((ev: Ev) => ({ ...ev, s: ot(ev.start), e: ot(ev.end) })),
    ];
  };
  const segments = (tracks: Track[]) =>
    spans(tracks.map(knots), false).map((g) => ({
      startTime: g.s,
      endTime: g.e,
      start: g.a[0]!,
      end: g.b[0]!,
      ...(tracks.length > 1 ? { start2: g.a[1]!, end2: g.b[1]! } : {}),
    }));
  // the game sums the scroll from the first speed event's start, which official charts put at 0
  const speedEvents = spans([knots("speed")], true, 0).map((g) => ({
    startTime: g.s,
    endTime: g.e,
    value: g.a[0]!,
  }));
  const lineBpm = f(base);

  // phc.ts speedFloor, its sums kept so each note costs a lookup
  const sec = (time: number) => (time * 1.875) / lineBpm;
  let fp = 0;
  const floors = speedEvents.map((ev, i) => {
    const s = Math.max(0, sec(ev.startTime));
    if (i > 0)
      fp += (s - Math.max(0, sec(speedEvents[i - 1]!.startTime))) * speedEvents[i - 1]!.value;
    return { s, e: sec(ev.endTime), v: ev.value, fp };
  });
  const notes = line.notes
    .map((n) => {
      const time = ot(n.beat);
      return { n, time, hold: n.type === 3 ? Math.max(1, ot(n.beat + n.hold) - time) : 0 };
    })
    .sort((a, b) => a.time - b.time || (a.n.id < b.n.id ? -1 : 1));
  let j = 0;
  let k = 0;
  const raws = notes.map(({ n, time, hold }) => {
    // the line's speed right after time scales a hold, the one up to it gives the floor position
    while (j + 1 < speedEvents.length && speedEvents[j + 1]!.startTime <= time) j++;
    const t = sec(time);
    while (k + 1 < floors.length && floors[k]!.e < t) k++;
    const g = floors[k]!;
    const note: RawNote = {
      type: n.type,
      time,
      positionX: f(n.x),
      holdTime: hold,
      speed: f(n.type === 3 ? n.speed * speedEvents[j]!.value : n.speed),
      floorPosition: f(g.fp + (t - g.s) * g.v),
    };
    return { note, above: n.above };
  });
  const raw: RawLine = {
    bpm: lineBpm,
    notesAbove: raws.filter((r) => r.above).map((r) => r.note),
    notesBelow: raws.filter((r) => !r.above).map((r) => r.note),
    speedEvents,
    judgeLineMoveEvents: segments(["x", "y"]),
    judgeLineRotateEvents: segments(["rotate"]),
    judgeLineDisappearEvents: segments(["alpha"]),
  };
  cache.set(line, { bpm, base, raw });
  return raw;
}

/** the project in the official chart format (version 3) */
export function bake(project: Project): RawChart {
  const base = baseBpm(project);
  return {
    formatVersion: 3,
    offset: f(project.offset),
    judgeLineList: project.lines.map((line) => bakeLine(line, project.bpm, base)),
    ...(project.blocks ? { blockAreaList: project.blocks } : {}),
  };
}
