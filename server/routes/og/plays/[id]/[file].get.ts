import { defineHandler, getRouterParam, HTTPError } from "nitro/h3";
import { catalogSong, isLevel, songLevels } from "../../../../../src/catalog";
import { renderPlaysCard } from "../../../../card";
import { unescaped } from "../../../../files";
import { jpegResponse } from "../../../../page";
import { chartPlays } from "../../../../replays";

// a chart ranking's card, the image of its page's link previews (<LEVEL>.jpg)
export default defineHandler(async (event) => {
  const song = catalogSong(unescaped(getRouterParam(event, "id")!));
  const level = /^(\w+)\.jpg$/.exec(getRouterParam(event, "file")!)?.[1];
  if (!song || !level || !isLevel(level) || !songLevels(song.id).includes(level))
    throw HTTPError.status(404);
  const plays = await chartPlays(0, song.id, level, 8, 0);
  const jpeg = await renderPlaysCard(song.id, level, plays);
  return jpegResponse(jpeg);
});
