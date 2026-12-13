import { defineHandler, HTTPError } from "nitro/h3";
import { catalogSong } from "../../../../../src/catalog";
import { game } from "../../../../../src/game";
import { LEVELS } from "../../../../../src/modules";
import { chartMomentResponse } from "../../../../cards/chart";
import { siteFile, unescaped } from "../../../../files";
import { or404 } from "../../../../page";

export default defineHandler((event) => {
  const { id, file } = event.context.params as { id: string; file: string };
  const song = catalogSong(unescaped(id));
  const level = /^(EZ|HD|IN|AT)\.png$/.exec(file)?.[1];
  const index = level ? (LEVELS as readonly string[]).indexOf(level) : -1;
  if (!song || index < 0 || song.constants[index] == null) throw HTTPError.status(404);
  const base = or404(siteFile(`/covers/${song.id}.${level}.og.avif`));
  return chartMomentResponse(event, base, game().chartStats![song.id]?.[index]?.lengthSec ?? 0);
});
