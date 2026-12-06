import type { RawBlockArea } from "../player/chart";

/** ticks per beat: 2^5 * 3^2 * 5 * 7, one official tick (1/32 beat) is 315 */
export const TPB = 10080;

export type Id = string;
/** 1 = tap, 2 = drag, 3 = hold, 4 = flick; `x` in line units, `speed` a multiplier */
export type Note = {
  id: Id;
  type: 1 | 2 | 3 | 4;
  beat: number;
  hold: number;
  x: number;
  above: boolean;
  speed: number;
};
/** `ease` is the RPE easing number (ease.ts) */
export type Ev = { id: Id; start: number; end: number; from: number; to: number; ease: number };
export const TRACKS = ["x", "y", "rotate", "alpha", "speed"] as const;
export type Track = (typeof TRACKS)[number];
/** a track's value when it has no event */
export const BLANK: Record<Track, number> = { x: 0.5, y: 0.5, rotate: 0, alpha: 1, speed: 1 };
export type Line = { id: Id; z: number; notes: Note[] } & Record<Track, Ev[]>;
export type Child = "notes" | Track;
export const CHILDREN: Child[] = ["notes", ...TRACKS];
export type Bpm = { id: Id; beat: number; bpm: number };
export type Meta = {
  title: string;
  composer: string;
  charter: string;
  illustrator: string;
  level: "EZ" | "HD" | "IN" | "AT" | "SP";
  difficulty: number;
  bar: number;
  audio?: { hash: string; size: number; type: string };
  cover?: string;
};
export const LEVELS: Meta["level"][] = ["EZ", "HD", "IN", "AT", "SP"];
export const META: Meta = {
  title: "",
  composer: "",
  charter: "",
  illustrator: "",
  level: "IN",
  difficulty: 0,
  bar: 4,
};
export type Project = {
  v: 1;
  id: Id;
  meta: Meta;
  offset: number;
  bpm: Bpm[];
  lines: Line[];
  blocks?: RawBlockArea[];
};

const session = Array.from({ length: 4 }, () => Math.floor(Math.random() * 36).toString(36)).join(
  "",
);
let count = 0;
/** padded so ids of one session sort in the order they were made */
export const newId = (): Id => session + (count++).toString(36).padStart(4, "0");

type Item = Line | Bpm | Note | Ev;
const rank = (o: Item) => ("z" in o ? o.z : "beat" in o ? o.beat : o.start);
/** sorts a list in its derived order: lines by z, bpm and notes by beat, events by start, then id */
export const sortSet = <T extends Item>(items: T[]) =>
  items.sort((a, b) => rank(a) - rank(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

type List = "lines" | "bpm" | Child;
/** a line in `put` carries only its own fields, its notes and events are put one by one */
export type Head = Omit<Line, Child>;
export type Op =
  | { op: "put"; list: List; in?: Id; v: Head | Bpm | Note | Ev }
  | { op: "del"; id: Id }
  | { op: "set"; id: Id; k: string; v: unknown };

export const head = (line: Head): Head => {
  const o: Record<string, unknown> = { ...line };
  for (const k of CHILDREN) delete o[k];
  return o as Head;
};

type Where = { list: List; in?: Id };
const LINES: Where = { list: "lines" };

/** applies ops in order, copying only what they touch; `inv` applied to the result gives `doc` back */
export function apply(doc: Project, ops: Op[]): { doc: Project; inv: Op[] } {
  const root = { ...doc };
  const where = new Map<Id, Where>();
  for (const b of doc.bpm) where.set(b.id, { list: "bpm" });
  for (const line of doc.lines) {
    where.set(line.id, LINES);
    for (const list of CHILDREN) for (const o of line[list]) where.set(o.id, { list, in: line.id });
  }
  // the lists touched so far, as maps by id, written back sorted at the end
  const sets = new Map<string, { w: Where; s: Map<Id, Item> }>();
  const keyOf = (w: Where) => (w.in === undefined ? w.list : `${w.in}/${w.list}`);
  const items = (w: Where) => {
    const key = keyOf(w);
    let set = sets.get(key);
    if (!set) {
      const list: Item[] =
        w.in === undefined
          ? root[w.list as "lines" | "bpm"]
          : (items(LINES).get(w.in) as Line)[w.list as Child];
      set = { w, s: new Map(list.map((o) => [o.id, o])) };
      sets.set(key, set);
    }
    return set.s;
  };

  const put = (op: Extract<Op, { op: "put" }>): Op[] => {
    const { v } = op;
    if (op.in !== undefined && !items(LINES).has(op.in)) return [];
    const w = where.get(v.id);
    const old = w && items(w).get(v.id);
    if (op.list === "lines") {
      const line: Record<string, unknown> = { ...v };
      for (const k of CHILDREN) line[k] = (old as Line | undefined)?.[k] ?? [];
      items(LINES).set(v.id, line as Line);
      where.set(v.id, LINES);
      return [old ? { op: "put", list: "lines", v: head(old as Line) } : { op: "del", id: v.id }];
    }
    if (w) items(w).delete(v.id);
    const to = { list: op.list, in: op.in };
    items(to).set(v.id, v as Item);
    where.set(v.id, to);
    return [old ? { op: "put", ...w, v: old as Bpm | Note | Ev } : { op: "del", id: v.id }];
  };

  const del = (id: Id): Op[] => {
    const w = where.get(id);
    if (!w) return [];
    const o = items(w).get(id)!;
    const inv: Op[] = [{ op: "put", ...w, v: w.list === "lines" ? head(o as Line) : o }];
    if (w.list === "lines")
      for (const list of CHILDREN) {
        const cw = { list, in: id };
        for (const c of items(cw).values()) {
          inv.push({ op: "put", ...cw, v: c });
          where.delete(c.id);
        }
        sets.delete(keyOf(cw));
      }
    items(w).delete(id);
    where.delete(id);
    return inv;
  };

  const set = ({ id, k, v }: Extract<Op, { op: "set" }>): Op[] => {
    let o: Record<string, unknown>;
    if (id === "meta") o = root.meta = { ...root.meta };
    else if (id === "root") o = root;
    else {
      const w = where.get(id);
      if (!w) return [];
      o = { ...items(w).get(id) };
      items(w).set(id, o as Item);
    }
    const inv: Op[] = [{ op: "set", id, k, v: o[k] }];
    if (v === undefined) delete o[k];
    else o[k] = v;
    return inv;
  };

  const invs = ops.map((op) =>
    op.op === "put" ? put(op) : op.op === "del" ? del(op.id) : set(op),
  );
  const lines = sets.get("lines")?.s as Map<Id, Line> | undefined;
  for (const { w, s } of sets.values()) {
    if (w === LINES) continue;
    const sorted = sortSet([...s.values()]);
    if (w.in === undefined) root.bpm = sorted as Bpm[];
    else if (lines?.has(w.in)) lines.set(w.in, { ...lines.get(w.in)!, [w.list]: sorted });
  }
  if (lines) root.lines = sortSet([...lines.values()]);
  return { doc: root, inv: invs.reverse().flat() };
}
