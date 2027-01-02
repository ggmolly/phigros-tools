import { existsSync, readFileSync } from "node:fs";
import { gameSongId } from "../src/catalog";
import {
  createJudge,
  decodeReplay,
  Mod,
  type ReplayClocks,
  type ReplayFrame,
  type ReplayHeader,
  type Result,
  rateOf,
  replayHeader,
  timingAccuracy,
} from "../src/coo";
import { offsetBins, touchGrid } from "../src/touches";
import {
  BEHIND,
  behind,
  drift,
  hooked,
  PACE,
  pace,
  pausesOf,
  rebuilt,
  stillAcross,
} from "./clocks";
import { chartOf, GAME_DIR, notesOf } from "./game";
import type { MatchPlayed } from "./queue";
import type { Judgement } from "./schema";
import { bytesOf, noteOffsets } from "./touches";

// plays judged again from their touches: replays by the worker, a 1v1's songs by its room before they count

const RESULT = [
  "score",
  "maxcombo",
  "perfect",
  "good",
  "bad",
  "miss",
  "early",
  "late",
  "accuracy",
] as const;
// a room's play is told without its early and late counts, and its accuracy isn't a replay's f32
const MATCHED = RESULT.slice(0, 6);

type Field = (typeof RESULT)[number];
export interface Compared {
  same: boolean;
  result: Judgement & { replayed: Record<Field, number> };
  timing: number | null;
  touches: Uint8Array;
  offsets: Uint8Array;
  hits: Uint8Array;
}

const notesIn = ({ perfect, good, bad, miss }: Pick<Result, "perfect" | "good" | "bad" | "miss">) =>
  perfect + good + bad + miss;

// stats() of mod/phigrospp/lua/game.lua as a replay's header keeps it, the same to the last bit
const accuracyOf = (result: Result) => {
  const notes = notesIn(result);
  return notes ? Math.fround(((result.perfect + 0.65 * result.good) / notes) * 100) : 100;
};

// what gives a play away whatever its result, nothing for a fair one
function flawOf(
  { mods, width, height }: ReplayHeader,
  frames: ReplayFrame[],
  { good, bad, miss, hits }: Result,
  clocks: ReplayClocks[],
) {
  // Sudden Death and Perfect end at their first bad or good, so no real replay has one
  if ((mods & Mod.SD && bad + miss) || (mods & Mod.PF && good + bad + miss))
    return "against its modifiers’ rules";
  // the narrower the screen, the closer the notes, until a finger in the middle of a line reaches them all. unfolded
  // phones are almost square, none is taller
  if (width < height) return `on a screen taller than wide, ${width}×${height}`;
  // a Nightcore score isn't for a slower song, nor any score for a song slowed down
  const speed = pace(frames) / rateOf(mods);
  if (!(Math.abs(speed - 1) <= PACE)) return `at ${speed.toFixed(3)}× its speed`;
  const late = behind(frames, rateOf(mods), hits);
  if (!(late <= BEHIND)) return `slowed by ${late.toFixed(1)} s in places`;
  if (clocks.some(({ scale }) => scale !== 1)) return "with Unity’s time scale changed";
  if (rebuilt(clocks) > 0.5) return "with clocks rebuilt from its frames";
  if (hooked(frames, clocks) > 0.1) return "with a delta time its clocks don’t give";
  if (!drift(frames, clocks).every((rate) => Math.abs(rate - 1) <= PACE))
    return "with the system’s clock off the audio’s or its frames’";
}

// a play judged again, and whether it gives the result its header says
export function compare(
  phc: Uint8Array,
  header: ReplayHeader,
  frames: ReplayFrame[],
  judged: Result,
  clocks: ReplayClocks[],
  fields: readonly Field[] = RESULT,
): Compared {
  // a play of chapter 9's story may end with its score frozen, never above the one it would have had
  const score = header.score === judged.frozen ? judged.frozen : judged.score;
  const given = { ...judged, score, accuracy: accuracyOf(judged) };
  const recorded = Object.fromEntries(fields.map((field) => [field, header[field]]));
  const replayed = Object.fromEntries(fields.map((field) => [field, given[field]]));
  const broken = flawOf(header, frames, judged, clocks);
  const same = !broken && fields.every((field) => recorded[field] === replayed[field]);
  return {
    same,
    result: {
      recorded,
      replayed: replayed as Record<Field, number>,
      broken,
      ...pausesOf(frames, clocks),
    },
    timing: timingAccuracy(judged.hits, header.mods),
    touches: bytesOf(touchGrid(header, frames)),
    offsets: bytesOf(offsetBins(judged.hits)),
    hits: bytesOf(noteOffsets(phc, judged.hits)),
  };
}

export const chartFile = (song: string, level: string, header: ReplayHeader) =>
  `${GAME_DIR}/chart-data/${song}/${chartOf(song, level, header)}.phc`;

/** a room's play, `judged` unless the site has no such chart. `broken` when it can't count whatever its result */
export function judgeMatch({
  song,
  level,
  mods,
  result,
  chunks,
}: Pick<MatchPlayed, "song" | "level" | "mods" | "result" | "chunks">) {
  const parts = chunks.map((chunk) => Buffer.from(chunk, "base64"));
  const header = { ...replayHeader(parts[0]!), ...result };
  const { game } = header;
  if (gameSongId(header.id) !== song || header.difficulty !== level || header.mods !== mods)
    return { game, broken: "of another chart or modifiers" };
  const chart = chartFile(song, level, header);
  if (!existsSync(chart)) return { game };
  const phc = readFileSync(chart);
  // it came chunk by chunk as it was played, fed the same way
  const live = createJudge(phc, header);
  try {
    for (const part of parts) live.feed(part);
    const played = parts.map((part) => decodeReplay(part));
    const frames = stillAcross(played.flatMap((part) => part.frames));
    const clocks = played.flatMap((part) => part.clocks);
    const judged = compare(phc, header, frames, live.result, clocks, MATCHED);
    const whole = notesIn(live.result) === notesOf(chart);
    return { game, judged, broken: judged.result.broken ?? (whole ? undefined : "left early") };
  } finally {
    live.free();
  }
}
