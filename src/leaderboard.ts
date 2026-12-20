import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { type FanPlays, fanPlaysPath } from "./fancharts";
import {
  type Board,
  type ChartPlays,
  chartPlaysPath,
  type PlayerRanking,
  ranking,
  rankingPath,
} from "./plays";

export const playerRankingPath = (page: number, q: string, points = false) =>
  rankingPath("/api/players", page, 0, q) + (points ? "&by=points" : "");

// these send the cookie since admins see unlisted players and a shadow banned player sees themself, so they can't
// live in src/plays.ts or src/fancharts.ts: the worker imports those and can't bundle `@tanstack/react-start/server`
const asking = () => ({ headers: { cookie: getRequestHeader("cookie") ?? "" } });

export const getPlayerRanking = createServerFn({ method: "GET" })
  .validator((search: { page: number; q: string; points: boolean }) => search)
  .handler(({ data }) =>
    ranking<PlayerRanking>(playerRankingPath(data.page, data.q, data.points), asking()),
  );

export const getChartPlays = createServerFn({ method: "GET" })
  .validator((search: { song: string; level: string; page: number; board: Board }) => search)
  .handler(({ data }) =>
    ranking<ChartPlays>(chartPlaysPath(data.song, data.level, data.page, data.board), asking()),
  );

export const getFanPlays = createServerFn({ method: "GET" })
  .validator((search: { id: string; page: number; modded: boolean }) => search)
  .handler(({ data }) =>
    ranking<FanPlays>(fanPlaysPath(data.id, data.page, data.modded), asking()),
  );
