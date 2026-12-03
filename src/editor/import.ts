import type { RawChart, RawLine, RawNote } from "../player/chart";
import {
  BLANK,
  type Ev,
  type Line,
  META,
  type Meta,
  type Note,
  newId,
  type Project,
  sortSet,
  TRACKS,
  type Track,
} from "./project";
import { round } from "./time";

type Seg = { s: number; e: number; a: number; b: number };

/** a track from official segments, in official time that `tick` converts */
function track(segs: Seg[], blank: number, tick: (t: number) => number): Ev[] {
  const out: Ev[] = [];
  let cur = blank;
  let lead: number | undefined;
  let end = segs[0]?.s ?? 0;
  const push = (s: number, e: number, from: number, to: number) => {
    out.push({ id: newId(), start: tick(s), end: tick(e), from, to, ease: 1 });
    cur = to;
  };
  const jump = (k: number, v: number) => {
    if (v !== cur) push(k, k, out.length ? cur : (lead ?? v), v);
  };
  for (let { s, e, a, b } of segs) {
    // the game holds a segment's first value before it, so through a gap too
    const flat = e <= s || a === b;
    const held = flat ? b : a;
    lead ??= held;
    if (s > end) jump(end, held);
    // overlapping the previous segment, it starts where that one ends
    if (s < end && end < e) {
      a += ((b - a) * (end - s)) / (e - s);
      s = end;
    }
    if (flat) jump(s, b);
    else {
      // the first event's from is also the value before it
      if (!out.length && a !== lead) push(s, s, lead, a);
      push(s, e, a, b);
    }
    end = Math.max(s, e);
  }
  return out;
}

/** the line speed right after official time t */
const speedAt = (line: RawLine, t: number) =>
  line.speedEvents.findLast((ev) => ev.startTime <= t)?.value ??
  line.speedEvents[0]?.value ??
  BLANK.speed;

/** a project from an official chart, at the BPM of its line with the most notes */
export function importChart(raw: RawChart, meta: Partial<Meta> = {}): Project {
  const count = (line: RawLine) => line.notesAbove.length + line.notesBelow.length;
  const bpm = raw.judgeLineList.reduce((a, b) => (count(b) > count(a) ? b : a)).bpm;
  // format 1 packs a move's x and y into one number: x.880.1000 + y.520
  const xy = (v: number, v2 = 0) =>
    raw.formatVersion === 3 ? [v, v2] : [Math.floor(v / 1000) / 880, (v % 1000) / 520];
  const lines = raw.judgeLineList.map((line, z) => {
    const tick = (t: number) => round((t * 315 * bpm) / line.bpm);
    const seg = (ev: { startTime: number; endTime: number }, a: number, b: number) => ({
      s: ev.startTime,
      e: ev.endTime,
      a,
      b,
    });
    const moves = line.judgeLineMoveEvents.map(
      (ev) => [ev, xy(ev.start, ev.start2), xy(ev.end, ev.end2)] as const,
    );
    const segs: Record<Track, Seg[]> = {
      x: moves.map(([ev, a, b]) => seg(ev, a[0]!, b[0]!)),
      y: moves.map(([ev, a, b]) => seg(ev, a[1]!, b[1]!)),
      rotate: line.judgeLineRotateEvents.map((ev) => seg(ev, ev.start, ev.end)),
      alpha: line.judgeLineDisappearEvents.map((ev) => seg(ev, ev.start, ev.end)),
      speed: line.speedEvents.map((ev) => seg(ev, ev.value, ev.value)),
    };
    const notes = (list: RawNote[], above: boolean) =>
      list.map((n): Note => {
        const hold = n.type === 3;
        const speed = speedAt(line, n.time);
        return {
          id: newId(),
          type: n.type,
          beat: tick(n.time),
          hold: hold ? tick(n.time + n.holdTime) - tick(n.time) : 0,
          x: n.positionX,
          above,
          speed: !hold ? n.speed : speed === 0 ? 1 : n.speed / speed,
        };
      });
    const out = {
      id: newId(),
      z,
      notes: sortSet([...notes(line.notesAbove, true), ...notes(line.notesBelow, false)]),
    } as Line;
    for (const t of TRACKS) out[t] = track(segs[t], BLANK[t], tick);
    return out;
  });
  return {
    v: 1,
    id: newId(),
    meta: { ...META, ...meta },
    offset: raw.offset,
    bpm: [{ id: newId(), beat: 0, bpm }],
    lines,
    ...(raw.blockAreaList ? { blocks: raw.blockAreaList } : {}),
  };
}
