import { catalogSong } from "./catalog";
import { game } from "./game";

// nine colours for a 3×3 grid, row by row (scripts/build-palettes.ts)
export function songPalette(songId: string): string[] | undefined {
  const song = catalogSong(songId);
  return song ? game().palettes[song.id] : undefined;
}
