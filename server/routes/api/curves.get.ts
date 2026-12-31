import { defineHandler, getQuery } from "nitro/h3";
import { songKey, songOfKey } from "../../../src/catalog";
import { curvesOf } from "../../curves";
import { or404 } from "../../page";

// how hard each chart of a song is over its length, by the song's id or a custom song's folder
export default defineHandler((event) => {
  const song = or404(songOfKey(String(getQuery(event).song)));
  return curvesOf(songKey(song));
});
