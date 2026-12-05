import { defineHandler, getQuery, HTTPError } from "nitro/h3";
import { catalogSong } from "../../../../../src/catalog";
import { game } from "../../../../../src/game";
import { LEVELS } from "../../../../../src/modules";
import { renderChartMoment } from "../../../../cards/chart";
import { addressOf } from "../../../../client";
import { siteFile, unescaped } from "../../../../files";
import { jpegResponse, or404 } from "../../../../page";
import { limiter } from "../../../../socket";

// link previews ask for a few moments of a chart, one per second asked
const moments = limiter({ moment: 30 });

export default defineHandler(async (event) => {
  const { id, file } = event.context.params as { id: string; file: string };
  const song = catalogSong(unescaped(id));
  const level = /^(EZ|HD|IN|AT)\.jpg$/.exec(file)?.[1];
  const index = level ? (LEVELS as readonly string[]).indexOf(level) : -1;
  if (!song || index < 0 || song.constants[index] == null) throw HTTPError.status(404);
  const base = or404(siteFile(`/covers/${song.id}.${level}.og.jpg`));
  const length = game().chartStats![song.id]?.[index]?.lengthSec ?? 0;
  const requested = Math.floor(Number(getQuery(event).t));
  const t = Number.isFinite(requested) ? Math.min(Math.max(requested, 0), Math.floor(length)) : 0;
  if (t && moments(addressOf(event.req), "moment")) throw HTTPError.status(429);
  return jpegResponse(
    await renderChartMoment(base, t, length),
    "public, max-age=86400, stale-while-revalidate=604800",
  );
});
