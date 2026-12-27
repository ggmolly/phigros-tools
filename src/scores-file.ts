import * as v from "valibot";
import { catalogSong } from "./catalog";
import { AppError } from "./i18n/errors";
import { blankSong, LEVELS, mergeSongs, type SongRecord } from "./modules";

// the score exports of two Discord bots, both under the game's song ids: PhiBot's phibot-records (JSON or CSV) and the
// Export.csv of PSL's /records export
const row = v.record(v.string(), v.unknown());
type Row = v.InferOutput<typeof row>;
const jsonFile = v.pipe(v.string(), v.parseJson(), v.object({ records: v.array(row) }));

// a quoted cell may hold commas, doubled quotes and line breaks
const CELL = /("(?:[^"]|"")*"|[^,\r\n]*)(,|\r?\n|$)/g;

function csvRows(text: string): Row[] {
  const lines: string[][] = [[]];
  for (const [, cell = "", end] of text.matchAll(CELL)) {
    lines.at(-1)!.push(cell.startsWith('"') ? cell.slice(1, -1).replaceAll('""', '"') : cell);
    if (end && end !== ",") lines.push([]);
  }
  const [head = [], ...rows] = lines;
  const names = head.map((name) => name.trim().toLowerCase());
  return rows.map((row) => Object.fromEntries(names.map((name, index) => [name, row[index]])));
}

// PhiBot says level and fc, PSL Difficulty and Stat
function readRow(row: Row): SongRecord | undefined {
  const songId = String(row.id).replace(/\.0$/, "");
  const level = LEVELS.findIndex((name) => name === (row.level ?? row.difficulty));
  const score = Number(row.score ?? 0);
  const accuracy = Number(row.acc || Number.NaN);
  const valid =
    Number.isInteger(score) && score >= 0 && score <= 1_000_000 && accuracy >= 0 && accuracy <= 100;
  if (!valid || catalogSong(songId)?.constants[level] == null) return;
  const fc = score === 1_000_000 || /^(true|fc|phi)$/i.test(String(row.fc ?? row.stat));
  const song = blankSong(songId);
  return {
    ...song,
    fc: fc ? 1 << level : 0,
    levels: song.levels.with(level, { score, accuracy }) as SongRecord["levels"],
  };
}

export function parseScores(text: string): { songs: SongRecord[]; skipped: number } {
  const body = text.replace(/^\uFEFF/, "").trim();
  const json = v.safeParse(jsonFile, body);
  const rows = json.success ? json.output.records : csvRows(body);
  const songs = rows.flatMap((row) => readRow(row) ?? []);
  if (!songs.length) throw new AppError("scoresUnknown");
  return { songs: mergeSongs([], songs), skipped: rows.length - songs.length };
}
