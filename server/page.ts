import { getQuery, type H3Event } from "nitro/h3";

/** Where the request's ?page= (from 1) starts. */
export function pageOffset(event: H3Event, size: number): number {
  return (Math.max(1, Math.floor(Number(getQuery(event).page)) || 1) - 1) * size;
}

/** The leaderboard's scope from ?verified=1: verified replays only, otherwise all. */
export const scopeOf = (event: H3Event) => (getQuery(event).verified === "1" ? 1 : 0);

/** A chart's board: the one of plays with modifiers from ?mods=1, otherwise the scope's. */
export const boardOf = (event: H3Event) => (getQuery(event).mods === "1" ? 2 : scopeOf(event));

/** A JPEG answer, kept by browsers for `cache` (an hour by default). */
/**
 * How a card drawn when asked is encoded: mozjpeg's quantisation table and progressive scans without its trellis, 9%
 * larger for a fifth of the time. The images made ahead of time keep mozjpeg.
 */
export const DRAWN = { quantisationTable: 3, progressive: true } as const;

export const jpegResponse = (jpeg: Uint8Array, cache = "public, max-age=3600") =>
  new Response(new Uint8Array(jpeg), {
    headers: { "content-type": "image/jpeg", "cache-control": cache },
  });
