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

/**
 * One song's per-difficulty chart stats (EZ/HD/IN/AT order, derived from the game's own chart files, see
 * scripts/build-chart-stats.ts) and theme colour. A server function: the browser never gets the stats.
 */
export const getSongDetails = createServerFn({ method: "GET" })
  .validator((songId: string) => songId)
  .handler(({ data: songId }) => {
    const id = canonicalSongId(songId);
    return {
      stats: game().chartStats![id] ?? null,
      themeColor: game().accents![id], // the cover's dominant colour, see scripts/build-accents.ts
    };
  });

/** A chart's line in a list of charts: what its page's stats table says first. */
export interface ChartRow {
  song: string;
  level: number;
  notes: number;
  avgNps: number;
  peakNps: number;
  lengthSec: number;
}

/** The stats of every chart, or of one chapter's, for the pages that list charts by their numbers. */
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
