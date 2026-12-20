import { defineHandler, getRouterParam } from "nitro/h3";
import { PLAYS_PAGE } from "../../../../src/plays";
import { renderPlaysCard } from "../../../cards/chart";
import { fanPlays } from "../../../fancharts";
import { or404, pngResponse } from "../../../page";

// a fan chart ranking's card, the image of its page's link previews (<board>.png)
export default defineHandler(async (event) => {
  const board = /^([0-9a-f]{32})\.png$/.exec(getRouterParam(event, "file")!)?.[1];
  // the page's own first page, which is cached
  const plays = board ? await fanPlays(board, PLAYS_PAGE, 0, false, "") : undefined;
  const chart = or404(plays?.chart);
  return pngResponse(await renderPlaysCard("", chart.level, plays!, chart));
});
