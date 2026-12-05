import { defineHandler, getRouterParam } from "nitro/h3";
import { canonicalSongId } from "../../../../../src/catalog";
import { PLAYS_PAGE } from "../../../../../src/plays";
import { unescaped } from "../../../../files";
import { boardOf, pageOffset } from "../../../../page";
import { chartPlays } from "../../../../replays";

export default defineHandler((event) =>
  chartPlays(
    boardOf(event),
    canonicalSongId(unescaped(getRouterParam(event, "id")!)),
    getRouterParam(event, "level")!,
    PLAYS_PAGE,
    pageOffset(event, PLAYS_PAGE),
  ),
);
