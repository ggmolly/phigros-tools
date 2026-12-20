import { defineHandler, getQuery, getRouterParam } from "nitro/h3";
import { PLAYS_PAGE } from "../../../../src/plays";
import { fanPlays } from "../../../fancharts";
import { pageOffset } from "../../../page";
import { seerOf } from "../../../session";

// a fan chart's leaderboard by its id, or by the sha512 of a file of it, which is all the game knows. ?mods=1 is
// the one of plays with modifiers
export default defineHandler(async (event) =>
  fanPlays(
    getRouterParam(event, "id")!,
    PLAYS_PAGE,
    pageOffset(event, PLAYS_PAGE),
    getQuery(event).mods === "1",
    await seerOf(event),
  ),
);
