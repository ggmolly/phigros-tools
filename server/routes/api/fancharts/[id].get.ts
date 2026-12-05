import { defineHandler, getRouterParam } from "nitro/h3";
import { PLAYS_PAGE } from "../../../../src/plays";
import { fanPlays } from "../../../fancharts";
import { pageOffset } from "../../../page";

// a fan chart's leaderboard by its id, or by the sha512 of a file of it, which is all the game knows
export default defineHandler((event) =>
  fanPlays(getRouterParam(event, "id")!, PLAYS_PAGE, pageOffset(event, PLAYS_PAGE)),
);
