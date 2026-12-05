import { readFileSync } from "node:fs";
import { defineHandler, getQuery, HTTPError } from "nitro/h3";
import satori from "satori";
import sharp from "sharp";
import { catalogSong } from "../../../../../src/catalog";
import { game } from "../../../../../src/game";
import { LEVELS } from "../../../../../src/modules";
import { cached } from "../../../../cache";
import { addressOf } from "../../../../client";
import { siteFile, unescaped } from "../../../../files";
import { DRAWN, jpegResponse } from "../../../../page";
import { limiter } from "../../../../socket";

// a moment of a chart is drawn for each second asked: one address asks for a few, as link previews do
const moments = limiter({ moment: 30 });
const W = 1200;
const H = 630;
const TAN = 0.25;

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const slanted = (w: number, h: number) =>
  `polygon(${h * TAN}px 0, ${w}px 0, ${w - h * TAN}px ${h}px, 0 ${h}px)`;
// satori takes React-element-shaped objects; plain ones keep this file free of a JSX setup
const box = (style: Record<string, unknown>, children?: unknown) => ({
  type: "div",
  props: { style: { display: "flex", position: "absolute", ...style }, children },
});

// one array for every card, so satori keeps the font it read
const fonts = cached(
  async () => [
    {
      name: "Saira",
      weight: 500 as const,
      style: "normal" as const,
      data: readFileSync(siteFile("/fonts/card/Saira-500.ttf")!),
    },
  ],
  { always: true, ttl: 0 },
);

/** The chart's card with the time `t` of the chart on its track, drawn once for each. */
const moment = cached(
  async (base: string, t: number, length: number) => {
    const p = length > 0 ? t / length : 0;
    // track from x 128 to 1072 in the band under the stats strip, thumb slides along it
    const x0 = 128;
    const track = 944;
    const thumb = 30;
    const filled = Math.max(14, track * p);
    const overlay = await satori(
      box({ left: 0, top: 0, width: W, height: H, fontFamily: "Saira", color: "#fff" }, [
        box({ left: 56, top: 582, width: 64, fontSize: 24 }, mmss(t)),
        box({
          left: x0,
          top: 596,
          width: track,
          height: 14,
          background: "rgba(0,0,0,0.55)",
          clipPath: slanted(track, 14),
        }),
        box({
          left: x0,
          top: 596,
          width: filled,
          height: 14,
          background: "rgba(255,255,255,0.3)",
          clipPath: slanted(filled, 14),
        }),
        box({
          left: x0 + (track - thumb) * p,
          top: 589,
          width: thumb,
          height: 28,
          background: "#fff",
          clipPath: slanted(thumb, 28),
        }),
        box(
          {
            left: 1086,
            top: 582,
            width: 64,
            fontSize: 24,
            justifyContent: "flex-end",
            color: "rgba(255,255,255,0.66)",
          },
          mmss(length),
        ),
      ]) as never,
      { width: W, height: H, fonts: await fonts() },
    );
    return sharp(base)
      .composite([{ input: Buffer.from(overlay), top: 0, left: 0 }])
      .jpeg({ quality: 84, ...DRAWN })
      .toBuffer();
  },
  { always: true, ttl: 0, max: 256 },
);

export default defineHandler(async (event) => {
  const { id, file } = event.context.params as { id: string; file: string };
  const song = catalogSong(unescaped(id));
  const level = /^(EZ|HD|IN|AT)\.jpg$/.exec(file)?.[1];
  const index = level ? (LEVELS as readonly string[]).indexOf(level) : -1;
  if (!song || index < 0 || song.constants[index] == null) throw HTTPError.status(404);
  const base = siteFile(`/covers/${song.id}.${level}.og.jpg`);
  if (!base) throw HTTPError.status(404);
  const length = game().chartStats![song.id]?.[index]?.lengthSec ?? 0;
  const requested = Math.floor(Number(getQuery(event).t));
  const t = Number.isFinite(requested) ? Math.min(Math.max(requested, 0), Math.floor(length)) : 0;
  if (t && moments(addressOf(event.req), "moment")) throw HTTPError.status(429);
  return jpegResponse(
    await moment(base, t, length),
    "public, max-age=86400, stale-while-revalidate=604800",
  );
});
