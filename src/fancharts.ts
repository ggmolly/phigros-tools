import { createServerFn } from "@tanstack/react-start";
import { type Play, ranking } from "./plays";

// a fan chart is one of PhiZone or Phira a player sent a replay of. the site keeps its text and links, never its files
export const FAN_SITES = { phizone: "PhiZone", phira: "Phira" } as const;
// a level the game doesn't have is played as SP
export const FAN_LEVELS = ["EZ", "HD", "IN", "AT", "SP"];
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

// `file` is the sha512 of the chart file it was played on: a board may hold plays of several
export interface FanPlay extends Play {
  file: string;
}

// no `chart` for one the site never saw a replay of
export interface FanPlays {
  chart?: FanChart;
  count: number;
  plays: FanPlay[];
}

export interface FanCharts {
  count: number;
  charts: (FanChart & { players: number })[];
}

export const FANS_PAGE = 30;

/** a chart's page on its site */
export const fanSource = ({ site, chart }: Pick<FanChart, "site" | "chart">) =>
  site === "phira" ? `https://phira.moe/chart/${chart}` : `https://www.phi.zone/charts/${chart}`;

// Phira's pictures are large, it serves a small one next to each
export const fanThumb = ({ site, cover }: Pick<FanChart, "site" | "cover">) =>
  cover && site === "phira" ? `${cover}.thumbnail` : cover;

export const getFanCharts = createServerFn({ method: "GET" })
  .validator((search: { q: string; page: number }) => search)
  .handler(({ data }) => ranking<FanCharts>("/api/fancharts", data.page, 0, data.q));

export const getFanPlays = createServerFn({ method: "GET" })
  .validator((search: { id: string; page: number }) => search)
  .handler(({ data }) =>
    ranking<FanPlays>(`/api/fancharts/${encodeURIComponent(data.id)}`, data.page, 0),
  );
