import { defineHandler, getQuery } from "nitro/h3";
import { PLAYS_PAGE } from "../../../src/plays";
import { holds } from "../../admin";
import { pageOffset } from "../../page";
import { playerRanking } from "../../replays";
import { seerOf } from "../../session";

// one page of the players by RKS, or by points with ?by=points, ?q= searching them by name or name#number
export default defineHandler(async (event) =>
  playerRanking(
    PLAYS_PAGE,
    pageOffset(event, PLAYS_PAGE),
    String(getQuery(event).q ?? "").slice(0, 64),
    !!(await holds(event)),
    getQuery(event).by === "points" ? "points" : "rks",
    await seerOf(event),
  ),
);
