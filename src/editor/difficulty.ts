import { LEVELS, type LevelName } from "../modules";
import { type Chart, linePose, segmentAt } from "../player/chart";
import model from "./difficulty.json";

/*
 * Estimates a chart's difficulty constant from its notes alone: how many notes per second the player faces (drags
 * count for little, they need no precise tap), how long the chart is, how hard its notes are to read (they come from
 * below their line among others from above, or show up very early), how many fall between the beats, plus the
 * level's own offset. The numbers are fitted to the game's charts by scripts/build-difficulty.ts into difficulty.json.
 */

const WINDOW = 2; // seconds of notes that make the density at an onset
const CHORD = 0.01; // notes this close in time are one onset
const SCREEN = 1 / 0.6; // a screen's height in floor units times the note's speed
const SLOW = 1.5; // seconds from the top of the screen to its line from which a note is seen coming too early
const BEAT = 32; // chart times in a beat

/** A note's type (0 tap, 1 drag, 2 hold, 3 flick), and 1 where it comes from below its line, is seen too early, is off the beat. */
export type Hit = { type: number; below: number; slow: number; off: number };

/** Notes hit together, at the second they land. */
export type Onset = { sec: number; hits: Hit[] };

export type Model = { weight: number[]; coef: number[] };

export function onsets(chart: Chart): Onset[] {
  const notes = chart.lines.flatMap((line) =>
    line.notes.map((n) => ({
      sec: n.sec,
      hit: {
        type: n.type - 1,
        // a line turned upside down sends its notes from below
        below: +((n.above ? 1 : -1) * linePose(line, n.sec).cos < 0),
        slow: +(n.speed * (segmentAt(line.speed, n.sec)?.v ?? 0) <= SCREEN / SLOW),
        off: +(Math.round((n.sec * line.bpm) / 1.875) % BEAT !== 0),
      },
    })),
  );
  notes.sort((a, b) => a.sec - b.sec);
  const out: Onset[] = [];
  for (const { sec, hit } of notes) {
    const last = out.at(-1);
    if (last && sec - last.sec < CHORD) last.hits.push(hit);
    else out.push({ sec, hits: [hit] });
  }
  return out;
}

/**
 * The log of the root mean square of the weighted notes per second, the log of the onset count, then the reading
 * (the share of weighted notes seen too early plus how mixed the notes from below and above are, 0 to 2) and the share
 * of weighted notes off the beat. A chart turned upside down all along reads as easily as one that never is.
 */
export function features(on: Onset[], weight: number[]): number[] {
  const load = on.map((onset) => onset.hits.reduce((sum, h) => sum + weight[h.type]!, 0));
  let window = 0;
  let from = 0;
  let squares = 0;
  on.forEach((onset, i) => {
    window += load[i]!;
    while (on[from]!.sec <= onset.sec - WINDOW) window -= load[from++]!;
    squares += (window / WINDOW) ** 2;
  });
  const total = load.reduce((sum, x) => sum + x, 0);
  const share = (key: "below" | "slow" | "off") =>
    on.reduce((s, o) => s + o.hits.reduce((t, h) => t + weight[h.type]! * h[key], 0), 0) / total;
  const below = share("below");
  return [
    Math.log(Math.sqrt(squares / on.length)),
    Math.log(on.length),
    2 * Math.min(below, 1 - below) + share("slow"),
    share("off"),
  ];
}

/** A chart's feature row for a level slot: the features, then one 1 for the slot among zeros. */
export const row = (on: Onset[], weight: number[], slot: number) => [
  ...features(on, weight),
  ...LEVELS.map((_, i) => +(i === slot)),
];

const terms = (m: Model, on: Onset[], slot: number) =>
  row(on, m.weight, slot).map((x, i) => x * m.coef[i]!);

export const predict = (m: Model, on: Onset[], slot: number) =>
  terms(m, on, slot).reduce((sum, x) => sum + x, 0);

/** What each input adds to the constant: the notes per second, the length, the reading, the rhythm and the level. */
export function parts(chart: Chart, level: LevelName | "SP") {
  const on = onsets(chart);
  if (!on.length) return { density: 0, length: 0, reading: 0, rhythm: 0, level: 0 };
  const [density, length, reading, rhythm, ...levels] = terms(
    model,
    on,
    level === "SP" ? 2 : LEVELS.indexOf(level),
  );
  return {
    density: density!,
    length: length!,
    reading: reading!,
    rhythm: rhythm!,
    level: levels.reduce((a, b) => a + b, 0),
  };
}

/** The constant a chart of this level would get, to a tenth. Special charts are rated like IN. */
export function estimate(chart: Chart, level: LevelName | "SP"): number {
  const sum = Object.values(parts(chart, level)).reduce((a, b) => a + b, 0);
  return Math.max(0, Math.round(sum * 10) / 10);
}
