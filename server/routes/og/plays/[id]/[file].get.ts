import { defineHandler, getRouterParam, HTTPError } from "nitro/h3";
import { catalogSong, isLevel, songLevels } from "../../../../../src/catalog";
import { CARD_PLACES } from "../../../../../src/plays";
import { renderPlaysCard } from "../../../../cards/chart";
import { unescaped } from "../../../../files";
import { pngResponse } from "../../../../page";
import { chartPlays } from "../../../../replays";

// a chart ranking's card, the image of its page's link previews (<LEVEL>.png)
export default defineHandler(async (event) => {
  const song = catalogSong(unescaped(getRouterParam(event, "id")!));
  const level = /^(\w+)\.png$/.exec(getRouterParam(event, "file")!)?.[1];
  if (!song || !level || !isLevel(level) || !songLevels(song.id).includes(level))
    throw HTTPError.status(404);
  const plays = await chartPlays(0, song.id, level, CARD_PLACES, 0, "");
  return pngResponse(await renderPlaysCard(song.id, level, plays));
});
