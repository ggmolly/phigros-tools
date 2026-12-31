import { createServerFn } from "@tanstack/react-start";
import { canonicalSongId, catalogSongs, customChapters, customSongs, songKey } from "./catalog";
import { game } from "./game";
import { api } from "./plays";

export interface ChartStats {
  notes: number;
  tap: number;
  drag: number;
  hold: number;
  flick: number;
  above: number;
  below: number;
  lines: number;
  lengthSec: number;
  avgNps: number;
  peakNps: number;
  maxChord: number;
  chordCount: number;
  holdSec: number;
  bpm: number;
  bpmMin: number;
  bpmMax: number;
  speedMin: number;
  speedMax: number;
  speedChanges: number;
  motionEvents: number;
  longestGapSec: number;
}

export const bpmRange = (s: ChartStats) =>
  s.bpmMin === s.bpmMax ? `${s.bpm}` : `${s.bpmMin}–${s.bpmMax}`;

// a server function so the browser never gets all the stats. `songId` is a song's id or a custom song's folder
export const getSongDetails = createServerFn({ method: "GET" })
  .validator((songId: string) => songId)
  .handler(({ data: songId }) => {
    const id = canonicalSongId(songId);
    return {
      stats: game().chartStats![id] ?? null,
      themeColor: game().accents![id], // the cover's dominant colour, see scripts/build-accents.ts
    };
  });

/** how hard a chart is over its length: bars from 0 to 1, and the second its hardest part starts at */
export interface Curve {
  bars: number[];
  peak: number;
}

/** by level, `song` being its id or a custom song's folder (server/curves.ts) */
export const getCurves = createServerFn({ method: "GET" })
  .validator((song: string) => song)
  .handler(({ data }) =>
    api<Record<string, Curve>>(`/api/curves?song=${encodeURIComponent(data)}`),
  );

// `song` is a song's id or a custom song's folder, `level` an index of LEVELS or CUSTOM_LEVELS
export interface ChartRow {
  song: string;
  level: number;
  notes: number;
  avgNps: number;
  peakNps: number;
  lengthSec: number;
}

// the game's charts, or a chapter's (a custom one too)
export const getChartRows = createServerFn({ method: "GET" })
  .validator((chapter?: string) => chapter)
  .handler(({ data: chapter }) =>
    (chapter && customChapters.includes(chapter) ? customSongs : catalogSongs).flatMap((song) =>
      chapter && song.chapter !== chapter
        ? []
        : (game().chartStats![songKey(song)] ?? []).flatMap((stats, level): ChartRow[] =>
            stats
              ? [
                  {
                    song: songKey(song),
                    level,
                    notes: stats.notes,
                    avgNps: stats.avgNps,
                    peakNps: stats.peakNps,
                    lengthSec: stats.lengthSec,
                  },
                ]
              : [],
          ),
    ),
  );
