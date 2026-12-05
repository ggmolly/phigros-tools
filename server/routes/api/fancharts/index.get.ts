import { defineHandler, getQuery } from "nitro/h3";
import { FANS_PAGE } from "../../../../src/fancharts";
import { fanCharts } from "../../../fancharts";
import { pageOffset } from "../../../page";

// the fan charts with a leaderboard, those `q` finds by title, composer or charter
export default defineHandler((event) =>
  fanCharts(String(getQuery(event).q ?? ""), FANS_PAGE, pageOffset(event, FANS_PAGE)),
);
