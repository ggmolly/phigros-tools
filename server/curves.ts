import { readFileSync } from "node:fs";
import { chartFile, customLevels, isCustom, songLevels, songOfKey } from "../src/catalog";
import type { Curve } from "../src/chartStats";
import { SECTION, strainsOf } from "../src/coo";
import { strainBars } from "../src/player/strain";
import { cached } from "./cache";
import { siteFile } from "./files";

const BARS = 40;

function curveOf(phc: Uint8Array): Curve {
  const strains = strainsOf(phc);
  const bars = strainBars(strains, 0, strains.length * SECTION, BARS);
  return {
    // rounded down, so only the hardest is 1
    bars: bars.map((bar) => Math.floor(bar * 100) / 100),
    peak: strains.indexOf(Math.max(...strains)) * SECTION,
  };
}

/** the curve of each chart of a song by its level, kept until the game's data changes */
export const curvesOf = cached(
  async (key: string): Promise<Record<string, Curve>> => {
    const song = songOfKey(key)!;
    const levels: string[] = isCustom(song) ? customLevels(song) : songLevels(song.id);
    return Object.fromEntries(
      levels.map((level) => [level, curveOf(readFileSync(siteFile(chartFile(song, level))!))]),
    );
  },
  { ttl: 0, always: true },
);
