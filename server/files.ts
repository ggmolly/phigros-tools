import { existsSync, statSync } from "node:fs";
import { defineHandler, getRouterParam, HTTPError } from "nitro/h3";
import { CHAPTERS, GAME_DIR } from "./game";

// here rather than with their code, which opens the database: the game's scripts draw cards without one
export const FAN_DIR = "./data/fancharts";
export const MODS_DIR = "./data/catalog";

const TYPES: Record<string, string> = {
  json: "application/json",
  txt: "text/plain; charset=utf-8",
  jpg: "image/jpeg",
  png: "image/png",
  avif: "image/avif",
  ttf: "font/ttf",
  webm: "audio/webm",
  mp4: "video/mp4",
};

// a 404 when it holds a broken escape ("%zz")
export function unescaped(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    throw HTTPError.status(404);
  }
}

export function siteFile(url: string) {
  const path = unescaped(url.split("?")[0]!);
  if (path.startsWith("/catalog/")) return `${MODS_DIR}/${path.slice("/catalog/".length)}`;
  if (path.startsWith("/chapters/")) {
    const file = `${CHAPTERS}/${path.slice("/chapters/".length)}`;
    return existsSync(file) ? file : undefined;
  }
  const fan = path.startsWith("/fan/") ? [`${FAN_DIR}/${path.slice("/fan/".length)}`] : [];
  return [...fan, `${GAME_DIR}${path}`, `./public${path}`].find((file) => existsSync(file));
}

// the first of `formats` wins a tie
export function encoding<F extends string>(header: string, formats: readonly F[]): F | undefined {
  const liked = new Map(
    header.split(",").map((part) => {
      const [name = "", ...params] = part.split(";").map((piece) => piece.trim());
      const q = params.find((param) => param.startsWith("q="));
      return [name.toLowerCase(), q ? Number(q.slice(2)) : 1] as const;
    }),
  );
  return formats
    .filter((format) => (liked.get(format) ?? 0) > 0)
    .sort((a, b) => liked.get(b)! - liked.get(a)!)[0];
}

// a path leaving the folder or naming a hidden file is a 404. ranges are answered because Safari plays
// no video without them
export async function serveFile(
  dir: string,
  path: string,
  request: Request,
  forever = false,
): Promise<Response> {
  const file = `${dir}/${path}`;
  const stats = statSync(file, { throwIfNoEntry: false });
  if (path.split("/").some((part) => !part || part.startsWith(".")) || !stats?.isFile())
    throw HTTPError.status(404);
  const { size, mtimeMs } = stats;
  const etag = `"${size.toString(36)}-${Math.floor(mtimeMs).toString(36)}"`;
  if (request.headers.get("if-none-match") === etag)
    return new Response(null, { status: 304, headers: { etag } });
  const headers = {
    "content-type": TYPES[path.split(".").pop()!] ?? "application/octet-stream",
    "cache-control": forever ? "public, max-age=31536000, immutable" : "public, max-age=300",
    "accept-ranges": "bytes",
    etag,
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (!range || !(range[1] || range[2])) return new Response(Bun.file(file), { headers });
  // "a-b", "a-" to the end, or "-n" for the last n bytes
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end)
    return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
  // read here: a sliced file given as the body is sent up to the file's end
  return new Response(
    await Bun.file(file)
      .slice(start, end + 1)
      .arrayBuffer(),
    {
      status: 206,
      headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}` },
    },
  );
}

// the route of a folder's files under its own path
export const serving = (dir: string) =>
  defineHandler((event) =>
    serveFile(dir, unescaped(getRouterParam(event, "path") ?? ""), event.req),
  );
