import { getQuery, type H3Event, HTTPError } from "nitro/h3";
import { LAST_PAGE } from "../src/plays";

export function pageOffset(event: H3Event, size: number): number {
  const page = Math.max(1, Math.floor(Number(getQuery(event).page)) || 1);
  if (page > LAST_PAGE) throw HTTPError.status(400, "Page too far");
  return (page - 1) * size;
}

// for like(): the user's own % and _ match only themselves
export const likeEscape = (text: string) => text.replace(/[\\%_]/g, "\\$&");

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
