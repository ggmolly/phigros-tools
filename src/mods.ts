import { createServerFn } from "@tanstack/react-start";
import { serverFetch } from "nitro/app";
import { CARDS } from "./plays";
import { SITE } from "./seo";

export interface Span {
  text: string;
  bold?: true;
  italic?: true;
  code?: true;
  // a web URL, or phigrospp://install/<owner>/<name> for another mod
  link?: string;
}

// width of a poster's smaller copy, enough for where it's shown beside text
export const SMALL = 704;

export interface Media {
  kind: "media";
  // kept with its etag so it's only made again when it changes
  src: string;
  etag?: string;
  poster: string;
  small?: string;
  clip?: string;
  width: number;
  height: number;
}

export type Block =
  | { kind: "heading"; level: number; spans: Span[] }
  | { kind: "text"; spans: Span[] }
  | { kind: "quote"; spans: Span[] }
  | { kind: "item"; mark: string; depth: number; spans: Span[] }
  | { kind: "code"; text: string; lang?: string }
  | { kind: "rule" }
  // the first row is the header
  | { kind: "table"; rows: Span[][][] }
  | Media;

export interface Mod {
  // owner/name on GitHub, lowercase
  repo: string;
  name: string;
  author: string;
  description: string;
  // tag of the latest signed release, whose asset is `file`
  version: string;
  file: "mod.zip" | "mod.lua";
  size: number;
  stars: number;
  updated: string;
  poster?: string;
  clip?: string;
  // Class.Method of each hook() call, for iOS where hooks are written ahead. null when one couldn't be read
  hooks: string[] | null;
}

export const modLink = (repo: string) => `phigrospp://install/${repo}`;

export const modImage = (mod?: Mod) => ({
  url: `${SITE}/og/mods/${mod ? `${mod.repo}.jpg` : "list.jpg"}`,
  ...CARDS.replay,
  alt: mod ? `${mod.name}, a mod for Phigros++ by ${mod.author}` : "Mods for Phigros++",
});

export const getMod = createServerFn({ method: "GET" })
  .validator((repo: string) => repo)
  .handler(async ({ data: repo }) => {
    const mod = (await getMods()).find((listed) => listed.repo === repo.toLowerCase());
    if (!mod) return null;
    const readme = await serverFetch(`/catalog/${mod.repo}/readme.json`);
    return { mod, blocks: readme.ok ? ((await readme.json()) as Block[]) : [] };
  });

export const getMods = createServerFn({ method: "GET" }).handler(async () => {
  const response = await serverFetch("/catalog/index.json");
  return response.ok ? ((await response.json()) as { mods: Mod[] }).mods : [];
});
