import { existsSync } from "node:fs";
import { defineHandler, HTTPError } from "nitro/h3";
import { CUSTOM_LEVELS, customLevels, customSong } from "../../../../../../src/catalog";
import { game } from "../../../../../../src/game";
import { chartMomentResponse } from "../../../../../cards/chart";
import { unescaped } from "../../../../../files";

// a custom chapter song's chart, as og/chart/[id]/[file] the game's: its card made by scripts/chapter-site.ts
export default defineHandler((event) => {
  const { chapter, song: slug, file } = event.context.params as Record<string, string>;
  const song = customSong(unescaped(chapter!), unescaped(slug!));
  const level = /^(EZ|HD|IN|AT|SP)\.png$/.exec(file!)?.[1];
  if (!song || !level || !customLevels(song).includes(level)) throw HTTPError.status(404);
  const base = `./data${decodeURIComponent(song.folder)}${level}.og.avif`;
  if (!existsSync(base)) throw HTTPError.status(404);
  const index = CUSTOM_LEVELS.indexOf(level as (typeof CUSTOM_LEVELS)[number]);
  return chartMomentResponse(event, base, game().chartStats![song.folder]?.[index]?.lengthSec ?? 0);
});
