import { createServerFn } from "@tanstack/react-start";
import { api } from "./plays";

// a training run of chartreux (server/chartreux.ts). `at` is when its log last grew, `best` its lowest validation
// loss and `size` its parameters
export interface Run {
  name: string;
  at: number;
  step: number;
  steps: number;
  size: string | null;
  hours: number | null;
  best: number | null;
}

// what one part of a run's log says at a step, by name
export type Row = { step: number } & Record<string, number>;

export const RUNS_PATH = "/api/chartreux";

export const getRuns = createServerFn({ method: "GET" }).handler(
  async () => (await api<Run[]>(RUNS_PATH)) ?? [],
);

export const fetchRows = (run: string, part: string, after: number): Promise<Row[]> =>
  fetch(`${RUNS_PATH}/${run}?part=${encodeURIComponent(part)}&after=${after}`).then((response) =>
    response.json(),
  );

// a training stops a few minutes every 10,000 steps, while its charts are measured
export const isLive = (run: Run, now: number) => run.step < run.steps && now - run.at < 600_000;

// at the pace it went so far, charts not counted
export function left(run: Run) {
  const minutes = Math.round((60 * (run.hours ?? 0) * (run.steps - run.step)) / run.step);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

const by = (what: string) =>
  ["val", "fan", "no prefix", "train"].flatMap((set) => [
    `${set} loss by ${what}`,
    `${set} accuracy by ${what}`,
  ]);

// the page's tabs and the parts of a log each shows
export const TABS: Record<string, string[]> = {
  Loss: ["loss", "onset loss"],
  Tokens: by("token"),
  Levels: by("level"),
  Charts: ["charts"],
  Layers: ["gradient by layer", "update over weight by layer", "weight norm by layer"],
  Training: ["gradient", "learning rate", "speed", "loss gained with another song"],
};

// the game's note colours come first: tap, flick, then drag
export const INKS = [
  "#3ecbff",
  "#ff5f81",
  "#ffe45c",
  "#74e08c",
  "#b8a1ff",
  "#ff9f4f",
  "#4fe3c9",
  "#f4f4f4",
];

// what the log puts first, as the database doesn't keep its order
const FIRST = [
  ...["val", "fan", "no prefix", "train"],
  ...["time", "note", "pos", "line", "dur", "motion", "value", "control"],
  ...["EZ", "HD", "IN", "AT", "UNK", "SP"],
  ...["note F1", "share without a fault", "mean norm", "loss tokens a second", "stem"],
];

export function metricsOf(rows: Row[]) {
  const names = new Set(rows.flatMap(Object.keys));
  names.delete("step");
  const rank = (name: string) => (FIRST.indexOf(name) + 1 || FIRST.length + 1) - 1;
  return [...names].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

export interface Point {
  step: number;
  mean: number;
  low: number;
  high: number;
}

// a metric averaged over every `width` steps, with how far it went on both sides
export function curve(rows: Row[], name: string, width: number): Point[] {
  const slices = Object.groupBy(rows, (row) => Math.ceil(row.step / width));
  return Object.values(slices).map((slice) => {
    const values = slice!.map((row) => row[name]!);
    return {
      step: slice!.at(-1)!.step,
      mean: values.reduce((sum, value) => sum + value) / values.length,
      low: Math.min(...values),
      high: Math.max(...values),
    };
  });
}

// round numbers between two others, about `count` of them
export function ticks(low: number, high: number, count: number) {
  const rough = (high - low) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const every = power * [1, 2, 5, 10].find((step) => step * power >= rough)!;
  const first = Math.ceil(low / every);
  return Array.from(
    { length: Math.floor(high / every) - first + 1 },
    (_, i) => (first + i) * every,
  );
}

const short = new Intl.NumberFormat("en", { maximumSignificantDigits: 4, notation: "compact" });
const percent = new Intl.NumberFormat("en", { maximumFractionDigits: 1, style: "percent" });

export const format = (value: number, share = false) =>
  share
    ? percent.format(value)
    : value && Math.abs(value) < 0.01
      ? value.toExponential(2)
      : short.format(value);
