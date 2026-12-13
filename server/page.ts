import { getQuery, type H3Event, HTTPError } from "nitro/h3";

export function pageOffset(event: H3Event, size: number): number {
  return (Math.max(1, Math.floor(Number(getQuery(event).page)) || 1) - 1) * size;
}

export const listOffset = (event: H3Event) =>
  Math.max(0, Math.floor(Number(getQuery(event).offset)) || 0);

export function or404<T>(value: T) {
  if (!value) throw HTTPError.status(404);
  return value as Exclude<T, undefined | null | "" | false | 0>;
}

const scopeOf = (event: H3Event) => (getQuery(event).verified === "1" ? 1 : 0);

// board 2 holds the plays with modifiers
export const boardOf = (event: H3Event) => (getQuery(event).mods === "1" ? 2 : scopeOf(event));

export const pngResponse = (png: Uint8Array, cache = "public, max-age=3600") =>
  new Response(new Uint8Array(png), {
    headers: { "content-type": "image/png", "cache-control": cache },
  });
