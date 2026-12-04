import { baseBpm, officialClock } from "./bake";
import { endOf, groupBy, HOLD_MIN, sameSpot, spot, startOf } from "./edit";
import { type Ev, type Id, type Note, type Project, TPB, TRACKS } from "./project";
import { secOf, tempo, tickOf } from "./time";

export type Kind =
  | "shortHold"
  | "duplicate"
  | "pastEnd"
  | "beforeStart"
  | "offGrid"
  | "drifts"
  | "overlap"
  | "backwards"
  | "badBpm"
  | "sameBeatBpm"
  | "tooManyLines"
  | "noTitle"
  | "noComposer"
  | "noCharter"
  | "noAudio"
  | "noCover";
/** the objects at fault, one issue per kind and line; the UI seeks to `tick` and selects `ids` */
export type Issue = { kind: Kind; line?: Id; ids: Id[]; tick?: number };

const GRIDS = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32];
const MAX_LINES = 100;
/** what the bake may move a note by, in seconds: it rounds to 1/32 beat, 5 ms at most at 180 BPM */
const DRIFT = 0.01;

export function verify(doc: Project, songSeconds?: number): Issue[] {
  const issues: Issue[] = [];
  const push = (kind: Kind, ids: Id[], tick?: number, line?: Id) => {
    if (ids.length) issues.push({ kind, line, ids: [...new Set(ids)], tick });
  };
  const found = (kind: Kind, os: (Note | Ev)[], line: Id) =>
    push(
      kind,
      os.map((o) => o.id),
      os.reduce((m, o) => Math.min(m, startOf(o)), Infinity),
      line,
    );

  const { meta } = doc;
  const missing: [Kind, unknown][] = [
    ["noTitle", meta.title.trim()],
    ["noComposer", meta.composer.trim()],
    ["noCharter", meta.charter.trim()],
    ["noAudio", meta.audio],
    ["noCover", meta.cover],
  ];
  for (const [kind, v] of missing) if (!v) issues.push({ kind, ids: [] });

  const marks = tempo(doc.bpm);
  const base = baseBpm(doc);
  // chart time 0 is `offset` seconds into the music
  const last = songSeconds === undefined ? Infinity : tickOf(marks, songSeconds - doc.offset);
  const ot = officialClock(doc.bpm, base);
  const moved = (t: number) => Math.abs((ot(t) * 1.875) / base - secOf(marks, t)) > DRIFT;
  for (const line of doc.lines) {
    const { notes } = line;
    const evs = TRACKS.flatMap((t) => line[t]);
    found(
      "shortHold",
      notes.filter((n) => n.type === 3 && n.hold < HOLD_MIN),
      line.id,
    );
    found(
      "duplicate",
      [...groupBy(notes, spot).values()].flatMap((g) =>
        g.filter((n) => g.some((o) => o !== n && sameSpot(o, n))),
      ),
      line.id,
    );
    found(
      "pastEnd",
      [...notes.filter((n) => endOf(n) > last), ...evs.filter((e) => e.start > last)],
      line.id,
    );
    // events start before 0 in every official chart: only notes can be lost there
    found(
      "beforeStart",
      notes.filter((n) => n.beat < 0),
      line.id,
    );
    found(
      "offGrid",
      notes.filter((n) => GRIDS.every((d) => n.beat % (TPB / d))),
      line.id,
    );
    found(
      "drifts",
      notes.filter((n) => moved(n.beat) || moved(endOf(n))),
      line.id,
    );
    found(
      "backwards",
      evs.filter((e) => e.end < e.start),
      line.id,
    );

    const tangled: Ev[] = [];
    for (const track of TRACKS) {
      let reach: Ev | undefined;
      for (const e of line[track]) {
        if (reach && e.start < reach.end) tangled.push(reach, e);
        if (!reach || e.end > reach.end) reach = e;
      }
    }
    found("overlap", tangled, line.id);
  }

  const bad = doc.bpm.filter((b) => !(b.bpm > 0));
  push(
    "badBpm",
    bad.map((b) => b.id),
    bad[0]?.beat,
  );
  for (let i = 1; i < doc.bpm.length; i++) {
    const [a, b] = [doc.bpm[i - 1]!, doc.bpm[i]!];
    if (a.beat === b.beat) push("sameBeatBpm", [a.id, b.id], b.beat);
  }
  // the first line too many is the one to go to
  const extra = doc.lines.slice(MAX_LINES).map((l) => l.id);
  push("tooManyLines", extra, undefined, extra[0]);
  return issues;
}
