import { type Bpm, TPB } from "./project";

/** where a BPM starts, in ticks and seconds */
export type Mark = { tick: number; sec: number; bpm: number };

/** the rounding used everywhere, as Lua can write it */
export const round = (x: number) => Math.floor(x + 0.5);

/** the last mark at or before v, else the first */
function markAt(marks: Mark[], key: "tick" | "sec", v: number) {
  let lo = 0;
  let hi = marks.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (marks[mid]![key] <= v) lo = mid;
    else hi = mid - 1;
  }
  return marks[lo]!;
}

/** the marks of a sorted BPM list, the first one starting at tick 0 whatever its beat */
export function tempo(bpm: Bpm[]): Mark[] {
  const marks: Mark[] = [];
  for (const b of bpm) {
    const tick = marks.length ? b.beat : 0;
    marks.push({ tick, sec: marks.length ? secOf(marks, tick) : 0, bpm: b.bpm });
  }
  return marks;
}

export function secOf(marks: Mark[], tick: number) {
  const m = markAt(marks, "tick", tick);
  return m.sec + ((tick - m.tick) * 60) / (TPB * m.bpm);
}

export function tickOf(marks: Mark[], sec: number) {
  const m = markAt(marks, "sec", sec);
  return round(m.tick + ((sec - m.sec) * TPB * m.bpm) / 60);
}

/** the nearest tick on a 1/divisor beat grid */
export function snap(tick: number, divisor: number) {
  const step = TPB / divisor;
  return round(round(tick / step) * step);
}

const GRIDS = [1, 2, 3, 4, 6, 8, 12, 16];
/** the coarsest beat division tick sits on, 0 if none */
export const gridOf = (tick: number) => GRIDS.find((d) => tick % (TPB / d) === 0) ?? 0;
