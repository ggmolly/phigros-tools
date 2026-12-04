import * as v from "valibot";
import { ease } from "./ease";
import {
  BLANK,
  type Bpm,
  CHILDREN,
  type Child,
  type Ev,
  type Id,
  type Line,
  type Note,
  newId,
  type Op,
  type Project,
  sortSet,
  TPB,
  TRACKS,
  type Track,
} from "./project";
import { secOf, tempo, tickOf } from "./time";

/** a hold lasts at least one official tick (1/32 beat), a new one a quarter beat */
export const HOLD_MIN = TPB / 32;
const HOLD = TPB / 4;

/** x is kept to 4 places, so moved and mirrored notes gather no float noise (and no -0, which JSON loses) */
const fixX = (x: number) => Math.round(x * 1e4) / 1e4 + 0;

/** a note or event with the id of its line */
export type Item = { list: Child; line: Id; v: Note | Ev };
export type Clip = { origin: number; items: Item[] };

const Num = v.pipe(v.number(), v.finite());
const ClipSchema = v.object({
  origin: Num,
  items: v.array(
    v.variant("list", [
      v.object({
        list: v.literal("notes"),
        line: v.string(),
        v: v.object({
          type: v.picklist([1, 2, 3, 4]),
          beat: Num,
          hold: Num,
          x: Num,
          above: v.boolean(),
          speed: Num,
        }),
      }),
      v.object({
        list: v.picklist(TRACKS),
        line: v.string(),
        v: v.object({ start: Num, end: Num, from: Num, to: Num, ease: Num }),
      }),
    ]),
  ),
});

/** the clip in pasted text, none when the text is anything else */
export function readClip(text: string): Clip | undefined {
  try {
    const clip = v.parse(ClipSchema, JSON.parse(text));
    // the ids are new ones once placed
    return { ...clip, items: clip.items.map((i) => ({ ...i, v: { ...i.v, id: "" } })) };
  } catch {
    return;
  }
}
/** what a gesture made: the ops and the ids of the new objects, to select them */
export type Made = { ops: Op[]; ids: Id[] };
export type Keep = "beat" | "time";

const isNote = (v: Note | Ev): v is Note => "beat" in v;
export const startOf = (v: Note | Ev) => (isNote(v) ? v.beat : v.start);
export const endOf = (v: Note | Ev) => (isNote(v) ? v.beat + v.hold : v.end);
const lineOf = (doc: Project, id: Id) => doc.lines.find((l) => l.id === id)!;

/** the notes and events with these ids */
function items(doc: Project, ids: Iterable<Id>): Item[] {
  const want = new Set(ids);
  return doc.lines.flatMap((line) =>
    CHILDREN.flatMap((list) =>
      (line[list] as (Note | Ev)[])
        .filter((v) => want.has(v.id))
        .map((v) => ({ list, line: line.id, v })),
    ),
  );
}
const notesOf = (doc: Project, ids: Iterable<Id>) =>
  items(doc, ids).flatMap(({ v }) => (isNote(v) ? [v] : []));
const eventsOf = (doc: Project, ids: Iterable<Id>) =>
  items(doc, ids).flatMap(({ v }) => (isNote(v) ? [] : [v]));

/** a `set` for each field of `patch` that changes */
const sets = (o: { id: Id }, patch: Record<string, unknown>) =>
  Object.entries(patch)
    .filter(([k, v]) => (o as Record<string, unknown>)[k] !== v)
    .map(([k, v]): Op => ({ op: "set", id: o.id, k, v }));

/** Map.groupBy, which browsers before 2024 lack */
export function groupBy<T, K>(items: Iterable<T>, key: (item: T) => K) {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(item);
  }
  return groups;
}

/** notes on one tick and side are on one spot when their x are about the same */
export const spot = (n: Note) => `${n.beat}/${n.above}`;
export const sameSpot = (a: Note, b: Note) =>
  a.beat === b.beat && a.above === b.above && Math.abs(a.x - b.x) < 1e-3;

/** deletes the notes of a line where `landing` notes are going */
function cleared(line: Line, landing: Note[]): Op[] {
  const at = groupBy(landing, spot);
  return line.notes
    .filter((old) => at.get(spot(old))?.some((n) => sameSpot(old, n)))
    .map((old) => ({ op: "del", id: old.id }));
}

/** the value of a track of a line at a tick, as bake makes it (before the first event, its `from`) */
export function valueAt(line: Line, track: Track, tick: number) {
  const evs = line[track];
  let lo = 0;
  let hi = evs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (evs[mid]!.start <= tick) lo = mid + 1;
    else hi = mid;
  }
  const e = evs[lo - 1];
  if (!e) return evs[0]?.from ?? BLANK[track];
  return tick >= e.end
    ? e.to
    : e.from + (e.to - e.from) * ease(e.ease, (tick - e.start) / (e.end - e.start));
}

// notes

/** a note of speed 1; one already on its spot is deleted, a hold lasts `hold` (at least HOLD_MIN) */
export function placeNote(
  doc: Project,
  lineId: Id,
  at: Pick<Note, "type" | "beat" | "x" | "above"> & { hold?: number; id?: Id },
): Op[] {
  const { hold = 0, id = newId(), ...rest } = at;
  const note: Note = { ...rest, id, hold: at.type === 3 ? Math.max(HOLD_MIN, hold) : 0, speed: 1 };
  return [
    ...cleared(lineOf(doc, lineId), [note]),
    { op: "put", list: "notes", in: lineId, v: note },
  ];
}

export const setHold = (doc: Project, id: Id, hold: number) =>
  notesOf(doc, [id]).flatMap((n) => sets(n, { hold: Math.max(HOLD_MIN, hold) }));

/**
 * moves the selection in time, what starts at or after tick 0 never before it (official charts start events before);
 * notes also across (`dx`) and to another line
 */
export function move(doc: Project, ids: Iterable<Id>, dTick: number, dx = 0, to?: Id): Op[] {
  const list = items(doc, ids);
  const first = list.reduce((m, { v }) => (startOf(v) < 0 ? m : Math.min(m, startOf(v))), Infinity);
  const d = Math.max(dTick, -first);
  return list.flatMap(({ list, line, v }): Op[] => {
    if (!isNote(v)) return sets(v, { start: v.start + d, end: v.end + d });
    const n = { ...v, beat: v.beat + d, x: fixX(v.x + dx) };
    return to === undefined || to === line
      ? sets(v, { beat: n.beat, x: n.x })
      : [{ op: "put", list, in: to, v: n }];
  });
}

export const flipSide = (doc: Project, ids: Iterable<Id>) =>
  notesOf(doc, ids).flatMap((n) => sets(n, { above: !n.above }));
export const mirror = (doc: Project, ids: Iterable<Id>) =>
  notesOf(doc, ids).flatMap((n) => sets(n, { x: fixX(-n.x) }));
export const setX = (doc: Project, ids: Iterable<Id>, x: number) =>
  notesOf(doc, ids).flatMap((n) => sets(n, { x: fixX(x) }));
export const setSpeed = (doc: Project, ids: Iterable<Id>, speed: number) =>
  notesOf(doc, ids).flatMap((n) => sets(n, { speed }));
/** a hold needs a length, the others none (it would still move their bake) */
export const setType = (doc: Project, ids: Iterable<Id>, type: Note["type"]) =>
  notesOf(doc, ids).flatMap((n) =>
    sets(n, { type, hold: type === 3 ? Math.max(n.hold, HOLD) : 0 }),
  );

// events

const born = (line: Line, track: Track, start: number, end: number, id: Id, to?: number): Op => {
  const from = valueAt(line, track, start);
  return {
    op: "put",
    list: track,
    in: line.id,
    v: { id, start, end, from, to: to ?? from, ease: 1 },
  };
};

/** a flat linear event holding the track's value at its start */
export const makeEvent = (
  doc: Project,
  lineId: Id,
  track: Track,
  start: number,
  end: number,
  id: Id = newId(),
): Op[] => [born(lineOf(doc, lineId), track, Math.min(start, end), Math.max(start, end), id)];

/** one edge of an event, stopping at the other */
export const moveEdge = (doc: Project, id: Id, edge: "start" | "end", tick: number) =>
  eventsOf(doc, [id]).flatMap((e) =>
    sets(e, edge === "start" ? { start: Math.min(tick, e.end) } : { end: Math.max(tick, e.start) }),
  );

export const setEvents = (doc: Project, ids: Iterable<Id>, k: "from" | "to" | "ease", v: number) =>
  eventsOf(doc, ids).flatMap((e) => sets(e, { [k]: v }));

/** a track's value can be set at a tick unless the tick is inside an event */
export const editableAt = (line: Line, track: Track, tick: number) =>
  !line[track].some((e) => e.start < tick && tick < e.end);

/** a line dragged on the stage at the playhead, a value per track: events ending or starting there follow, else a jump */
export function setValueAt(
  doc: Project,
  lineId: Id,
  tick: number,
  values: Partial<Record<Track, number>>,
): Op[] {
  const line = lineOf(doc, lineId);
  return Object.entries(values).flatMap(([track, value]): Op[] => {
    const t = track as Track;
    const edges = line[t].filter((e) => e.start === tick || e.end === tick);
    if (edges.length)
      return edges.flatMap((e) =>
        sets(e, {
          ...(e.end === tick && { to: value }),
          ...(e.start === tick && e.start < e.end && { from: value }),
        }),
      );
    if (!editableAt(line, t, tick) || valueAt(line, t, tick) === value) return [];
    return [born(line, t, tick, tick, newId(), value)];
  });
}

// both kinds

export const remove = (doc: Project, ids: Iterable<Id>): Op[] =>
  items(doc, ids).map(({ v }) => ({ op: "del", id: v.id }));

export function copy(doc: Project, ids: Iterable<Id>): Clip {
  const list = items(doc, ids);
  return { origin: list.reduce((m, { v }) => Math.min(m, startOf(v)), Infinity), items: list };
}

const later = (v: Note | Ev, d: number): Note | Ev =>
  isNote(v) ? { ...v, beat: v.beat + d } : { ...v, start: v.start + d, end: v.end + d };

/** puts the clip's objects `shift` later, each on the line `onto` says if it exists */
function place(doc: Project, clip: Clip, shift: number, onto: (i: Item) => Id): Made {
  const lines = new Map(doc.lines.map((l) => [l.id, l]));
  const made = clip.items.flatMap((i) => {
    const to = lines.get(onto(i));
    return to ? [{ list: i.list, to, v: { ...later(i.v, shift), id: newId() } }] : [];
  });
  const landing = groupBy(
    made.filter((m) => m.list === "notes"),
    (m) => m.to,
  );
  const dels = [...landing].flatMap(([line, ms]) =>
    cleared(
      line,
      ms.map((m) => m.v as Note),
    ),
  );
  return {
    ops: [...dels, ...made.map(({ list, to, v }): Op => ({ op: "put", list, in: to.id, v }))],
    ids: made.map((m) => m.v.id),
  };
}

/** pastes at a tick: a clip from one line goes to `lineId`, else each object to its own line */
export function paste(doc: Project, clip: Clip, tick: number, lineId: Id): Made {
  const one = new Set(clip.items.map((i) => i.line)).size === 1;
  return place(doc, clip, tick - clip.origin, (i) => (one ? lineId : i.line));
}

/** copies the selection to start `step` ticks after its last tick, on its own lines */
export function clone(doc: Project, ids: Iterable<Id>, step: number): Made {
  const clip = copy(doc, ids);
  const last = clip.items.reduce((m, { v }) => Math.max(m, endOf(v)), -Infinity);
  return place(doc, clip, last - clip.origin + step, (i) => i.line);
}

export const selectAll = (doc: Project, lineId: Id): Id[] => {
  const line = lineOf(doc, lineId);
  return CHILDREN.flatMap((list) => (line[list] as (Note | Ev)[]).map((v) => v.id));
};

/** the notes touching a box, its ranges in order */
export const notesIn = (line: Line, t0: number, t1: number, x0: number, x1: number) =>
  line.notes
    .filter((n) => n.beat <= t1 && endOf(n) >= t0 && n.x >= x0 && n.x <= x1)
    .map((n) => n.id);

// lines and timing

export function addLine(doc: Project): { ops: Op[]; id: Id } {
  const id = newId();
  return { ops: [{ op: "put", list: "lines", v: { id, z: (doc.lines.at(-1)?.z ?? -1) + 1 } }], id };
}

export const removeLine = (id: Id): Op[] => [{ op: "del", id }];

/** moves a line to `index` among the others, with a z between its new neighbours */
export function reorder(doc: Project, id: Id, index: number): Op[] {
  const rest = doc.lines.filter((l) => l.id !== id);
  const before = rest[index - 1];
  const after = rest[index];
  const z =
    before && after ? (before.z + after.z) / 2 : before ? before.z + 1 : (after?.z ?? 1) - 1;
  return sets(lineOf(doc, id), { z });
}

/**
 * with `next` as the BPM list, sets every note, event and later BPM point to the tick that keeps its time
 * in seconds; `edited` is the point the caller changed, which keeps what it was given
 */
function keepTime(doc: Project, next: Bpm[], edited?: Id): Op[] {
  const old = tempo(doc.bpm);
  const secs = new Map(doc.bpm.map((b) => [b.id, secOf(old, b.beat)]));
  const list = sortSet(next.map((b) => ({ ...b })));
  const ops: Op[] = [];
  for (let j = 1; j < list.length; j++) {
    const b = list[j]!;
    if (b.id === edited) continue;
    const beat = tickOf(tempo(list.slice(0, j)), secs.get(b.id)!);
    ops.push(...sets(b, { beat }));
    b.beat = beat;
  }
  const marks = tempo(list);
  const at = (tick: number) => tickOf(marks, secOf(old, tick));
  for (const line of doc.lines) {
    for (const n of line.notes) {
      const beat = at(n.beat);
      ops.push(...sets(n, { beat, hold: n.hold && at(n.beat + n.hold) - beat }));
    }
    for (const track of TRACKS)
      for (const e of line[track]) ops.push(...sets(e, { start: at(e.start), end: at(e.end) }));
  }
  return ops;
}

/** a BPM change; `keep` says what stays put: the notes' beats, or their time in seconds */
const retimed = (doc: Project, keep: Keep, ops: Op[], next: Bpm[], edited?: Id) =>
  keep === "time" ? [...ops, ...keepTime(doc, next, edited)] : ops;

/** a tempo point fits at a beat strictly between its neighbours, the first point staying at the start */
export function bpmFits(doc: Project, beat: number, id?: Id) {
  const i =
    id === undefined
      ? doc.bpm.findLastIndex((b) => b.beat < beat) + 1
      : doc.bpm.findIndex((b) => b.id === id);
  const before = doc.bpm[i - 1];
  const after = doc.bpm[id === undefined ? i : i + 1];
  return !!before && beat > before.beat && (!after || beat < after.beat);
}

export function addBpm(
  doc: Project,
  beat: number,
  bpm: number,
  keep: Keep,
  id: Id = newId(),
): Op[] {
  if (!bpmFits(doc, beat)) return [];
  const b = { id, beat, bpm };
  return retimed(doc, keep, [{ op: "put", list: "bpm", v: b }], [...doc.bpm, b], id);
}

export const moveBpm = (doc: Project, id: Id, beat: number, keep: Keep): Op[] =>
  !bpmFits(doc, beat, id)
    ? []
    : retimed(
        doc,
        keep,
        [{ op: "set", id, k: "beat", v: beat }],
        doc.bpm.map((b) => (b.id === id ? { ...b, beat } : b)),
        id,
      );

export const setBpm = (doc: Project, id: Id, bpm: number, keep: Keep) =>
  retimed(
    doc,
    keep,
    [{ op: "set", id, k: "bpm", v: bpm }],
    doc.bpm.map((b) => (b.id === id ? { ...b, bpm } : b)),
    id,
  );

export const removeBpm = (doc: Project, id: Id, keep: Keep) =>
  retimed(
    doc,
    keep,
    [{ op: "del", id }],
    doc.bpm.filter((b) => b.id !== id),
  );

export const setOffset = (doc: Project, offset: number): Op[] =>
  offset === doc.offset ? [] : [{ op: "set", id: "root", k: "offset", v: offset }];

/** the BPM of taps (ms) once there are four: the first two are ignored, the rest averaged */
export const tapBpm = (taps: number[]) =>
  taps.length < 4 ? undefined : (60000 * (taps.length - 3)) / (taps.at(-1)! - taps[2]!);
