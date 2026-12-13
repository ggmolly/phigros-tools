import { createServerFn } from "@tanstack/react-start";
import { customOfChart, songPath } from "./catalog";
import { LEVELS, type RawChart } from "./coo";
import { type Play, ranking, rankingPath } from "./plays";

// a fan chart is one of PhiZone or Phira a player sent a replay of, or of a Phigros++ custom chapter (`phigrospp`,
// data/chapters). the site keeps its text and links, and what its player shows a replay of it with (/fan/,
// server/fancharts.ts), or a file a player's own chapter brought (`file`), which the site only judges on
export const FAN_SITES = {
  phizone: "PhiZone",
  phira: "Phira",
  phigrospp: "Phigros++",
  file: "File",
} as const;
// a level the game doesn't have is played as SP
export const FAN_LEVELS: string[] = LEVELS;
export type FanSite = keyof typeof FAN_SITES;

export interface FanChart {
  // the leaderboard it's on: every file with the same played notes shares one
  board: string;
  site: FanSite;
  // its id on its site
  chart: string;
  title: string;
  composer: string;
  charter: string;
  level: string;
  difficulty: number;
  // what it's worth in points at 100%: its chapter's constant, else its computed difficulty. null until the site
  // computed it
  worth: number | null;
  // its picture on its site, "" without one
  cover: string;
}

/** what a chart names next to its file. `gifs` are its textures shown as GIFs, whose frames the site keeps too */
export type FileKind = "textures" | "gifs" | "sounds" | "videos" | "shaders";

// the hit sounds of the game a note may take instead of its own
const BUILT_IN = { tap: 1, drag: 1, flick: 1 };

const sorted = (names: (string | false | undefined)[]) =>
  [...new Set(names.filter((name) => typeof name === "string"))].sort();

/** the files a chart names, each once by kind: the site keeps them named by their place here */
export function filesOf(chart: RawChart): Record<FileKind, string[]> {
  const { lines = [], videos = [], effects = [] } = chart.extras ?? {};
  return {
    textures: sorted(lines.map((line) => line.texture)),
    gifs: sorted(lines.map((line) => line.gif && line.texture)),
    sounds: sorted(
      lines.flatMap((line) =>
        (line.looks ?? []).map(({ sound }) => !(sound && sound in BUILT_IN) && sound),
      ),
    ),
    videos: sorted(videos.map((video) => video.file)),
    shaders: sorted(effects.map((effect) => effect.file)),
  };
}

// a GIF's frames are laid in its `.png`, their size and delays in its `.json`
const KEPT: Record<FileKind, [string, string]> = {
  textures: ["tex-", ".png"],
  gifs: ["gif-", ""],
  sounds: ["sound-", ".webm"],
  videos: ["video-", ".mp4"],
  shaders: ["shader-", ".txt"],
};

/** the name the site keeps a chart's file under, by its kind and place in `filesOf` */
export const keptName = (kind: FileKind, place: number) =>
  `${KEPT[kind][0]}${place}${KEPT[kind][1]}`;

/** where a chart's files are, by kind and the name the chart gives each */
export type Files = Partial<Record<FileKind, Record<string, string>>>;

/** a chart's files at `url`, leaving out those it gives none */
export function filesAt(
  chart: RawChart,
  url: (kind: FileKind, name: string, place: number) => string | undefined,
): Files {
  const files: Files = {};
  for (const [kind, names] of Object.entries(filesOf(chart)) as [FileKind, string[]][]) {
    const found = names.flatMap((name, place) => {
      const at = url(kind, name, place);
      return at ? [[name, at] as const] : [];
    });
    files[kind] = Object.fromEntries(found);
  }
  return files;
}

/** what the site keeps of a GIF's frames next to them: its size, how many frames are across their sheet and how
 * long each shows in ms */
export interface KeptGif {
  width: number;
  height: number;
  columns: number;
  delays: number[];
}

/** a file the site keeps of a chart, by the sha512 of the chart's file */
export const fanFile = (hash: string, name: string) => `/fan/${hash}/${name}`;

// a chart as a play of it shows it: `file` is the sha512 of the chart file played, `kept` whether the site has its song
export interface FanPlayed extends FanChart {
  file: string;
  kept: boolean;
}

// `file` is the sha512 of the chart file it was played on: a board may hold plays of several
interface FanPlay extends Play {
  file: string;
}

// no `chart` for one the site never saw a replay of. `file` is the first file of the board the site saw
export interface FanPlays {
  chart?: FanChart & { file: string };
  count: number;
  plays: FanPlay[];
}

export interface FanCharts {
  count: number;
  charts: (FanChart & { players: number })[];
}

export const FANS_PAGE = 30;

/** a chart's page on its site, a custom chapter's being its song's here */
export function fanSource({ site, chart }: Pick<FanChart, "site" | "chart">) {
  if (site === "file") return undefined;
  if (site === "phigrospp") {
    const song = customOfChart(chart);
    return song ? songPath(song) : "/charts";
  }
  return site === "phira"
    ? `https://phira.moe/chart/${chart}`
    : `https://www.phi.zone/charts/${chart}`;
}

// a chart's difficulty, "?" for one that has none (the April Fools charts)
export const fanDifficulty = (difficulty: number) => (difficulty ? difficulty.toFixed(1) : "?");

export const fanWorth = (worth: number | null) => (worth ? worth.toFixed(1) : "-");

// Phira's pictures are large, it serves a small one next to each
export const fanThumb = ({ site, cover }: Pick<FanChart, "site" | "cover">) =>
  cover && site === "phira" ? `${cover}.thumbnail` : cover;

export const fanChartsPath = (page: number, q: string, hardest = false) =>
  rankingPath("/api/fancharts", page, 0, q) + (hardest ? "&sort=worth" : "");

// a fan chart's boards are all its plays without modifiers, or those with
export const fanPlaysPath = (id: string, page: number, modded: boolean) =>
  rankingPath(`/api/fancharts/${encodeURIComponent(id)}`, page, modded ? 2 : 0);

export const getFanCharts = createServerFn({ method: "GET" })
  .validator((search: { q: string; page: number; hardest: boolean }) => search)
  .handler(({ data }) => ranking<FanCharts>(fanChartsPath(data.page, data.q, data.hardest)));

export const getFanPlays = createServerFn({ method: "GET" })
  .validator((search: { id: string; page: number; modded: boolean }) => search)
  .handler(({ data }) => ranking<FanPlays>(fanPlaysPath(data.id, data.page, data.modded)));
