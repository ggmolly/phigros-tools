import { createServerFn } from "@tanstack/react-start";
import { canonicalSongId, catalogSongs } from "./catalog";
import { game } from "./game";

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

// a server function so the browser never gets all the stats
export const getSongDetails = createServerFn({ method: "GET" })
  .validator((songId: string) => songId)
  .handler(({ data: songId }) => {
    const id = canonicalSongId(songId);
    return {
      stats: game().chartStats![id] ?? null,
      themeColor: game().accents![id], // the cover's dominant colour, see scripts/build-accents.ts
    };
  });

// a custom song's, by the url of its folder (server/game.ts)
export const getCustomStats = createServerFn({ method: "GET" })
  .validator((folder: string) => folder)
  .handler(({ data: folder }) => game().customStats![folder] ?? null);
export interface ChartRow {
  song: string;
  level: number;
  notes: number;
  avgNps: number;
  peakNps: number;
  lengthSec: number;
}

export const getChartRows = createServerFn({ method: "GET" })
  .validator((chapter?: string) => chapter)
  .handler(({ data: chapter }) =>
    catalogSongs.flatMap((song) =>
      chapter && song.chapter !== chapter
        ? []
        : (game().chartStats![song.id] ?? []).flatMap((stats, level): ChartRow[] =>
            stats
              ? [
                  {
                    song: song.id,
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
