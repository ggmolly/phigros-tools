import { LEVELS, type LevelName } from "../modules";
import { type Chart, linePose, segmentAt } from "../player/chart";
import model from "./difficulty.json";

// estimates a chart's constant from note density, length, reading difficulty and off-beat notes
// the weights are fitted to the game's charts by scripts/build-difficulty.ts into difficulty.json

const WINDOW = 2; // seconds of notes that make the density at an onset
const CHORD = 0.01; // notes this close in time are one onset
const SCREEN = 1 / 0.6; // a screen's height in floor units times the note's speed
const SLOW = 1.5; // seconds from the top of the screen to its line from which a note is seen coming too early
const BEAT = 32; // chart times in a beat

/** a note's type (0 tap, 1 drag, 2 hold, 3 flick), then 1 when it comes from below, is seen too early or is off the beat */
export type Hit = { type: number; below: number; slow: number; off: number };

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

// log RMS of weighted notes per second, log onset count, reading (share seen too early plus the mix
// from below and above, 0 to 2) and share off the beat; a chart flipped all along reads as unflipped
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

/** the features, then a one-hot of the level slot */
export const row = (on: Onset[], weight: number[], slot: number) => [
  ...features(on, weight),
  ...LEVELS.map((_, i) => +(i === slot)),
];

const terms = (m: Model, on: Onset[], slot: number) =>
  row(on, m.weight, slot).map((x, i) => x * m.coef[i]!);

export const predict = (m: Model, on: Onset[], slot: number) =>
  terms(m, on, slot).reduce((sum, x) => sum + x, 0);

/** what each input adds to the constant: notes per second, length, reading, rhythm and level */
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

/** rounded to a tenth, special charts are rated like IN */
export function estimate(chart: Chart, level: LevelName | "SP"): number {
  const sum = Object.values(parts(chart, level)).reduce((a, b) => a + b, 0);
  return Math.max(0, Math.round(sum * 10) / 10);
}
