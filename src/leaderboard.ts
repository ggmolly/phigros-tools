import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { type PlayerRanking, ranking, rankingPath } from "./plays";

export const playerRankingPath = (page: number, q: string, points = false) =>
  rankingPath("/api/players", page, 0, q) + (points ? "&by=points" : "");

// sends the cookie since admins see everyone, so it can't live in src/plays.ts: the worker imports that file
// and can't bundle `@tanstack/react-start/server`
export const getPlayerRanking = createServerFn({ method: "GET" })
  .validator((search: { page: number; q: string; points: boolean }) => search)
  .handler(({ data }) =>
    ranking<PlayerRanking>(playerRankingPath(data.page, data.q, data.points), {
      headers: { cookie: getRequestHeader("cookie") ?? "" },
    }),
  );
