import { defineHandler, getRouterParam } from "nitro/h3";
import { renderRoomCard } from "../../../cards/chart";
import { or404, pngResponse } from "../../../page";
import { roomPage } from "../../../rooms";

// a room's card, the image of its page's link previews (<id>.png)
export default defineHandler(async (event) => {
  const id = /^(\w+)\.png$/.exec(getRouterParam(event, "file")!)?.[1];
  const page = or404(id && (await roomPage(id.toUpperCase())));
  return pngResponse(await renderRoomCard(page));
});
