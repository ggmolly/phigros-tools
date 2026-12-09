import { createServerFn } from "@tanstack/react-start";
import { customOfChart, songPath } from "./catalog";
import { LEVELS } from "./editor/project";
import type { RawChart } from "./player/chart";
import { type Play, ranking, rankingPath } from "./plays";

// a fan chart is one of PhiZone or Phira a player sent a replay of, or of a Phigros++ custom chapter (`phigrospp`,
// data/chapters). the site keeps its text and links, and what its player shows a replay of it with (/fan/,
// server/fancharts.ts)
export const FAN_SITES = { phizone: "PhiZone", phira: "Phira", phigrospp: "Phigros++" } as const;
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
  // its picture on its site, "" without one
  cover: string;
}

/** the images a chart's lines show, each once: the site keeps them named by their place here */
export const texturesOf = (chart: RawChart) =>
  [...new Set(chart.extras?.lines.flatMap((line) => line.texture ?? []))].sort();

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

// Phira's pictures are large, it serves a small one next to each
export const fanThumb = ({ site, cover }: Pick<FanChart, "site" | "cover">) =>
  cover && site === "phira" ? `${cover}.thumbnail` : cover;

export const fanChartsPath = (page: number, q: string) => rankingPath("/api/fancharts", page, 0, q);

export const fanPlaysPath = (id: string, page: number) =>
  rankingPath(`/api/fancharts/${encodeURIComponent(id)}`, page, 0);

export const getFanCharts = createServerFn({ method: "GET" })
  .validator((search: { q: string; page: number }) => search)
  .handler(({ data }) => ranking<FanCharts>(fanChartsPath(data.page, data.q)));

export const getFanPlays = createServerFn({ method: "GET" })
  .validator((search: { id: string; page: number }) => search)
  .handler(({ data }) => ranking<FanPlays>(fanPlaysPath(data.id, data.page)));
