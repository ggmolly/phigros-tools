import { defineHandler, getRouterParam } from "nitro/h3";
import { renderRoomCard } from "../../../cards/chart";
import { jpegResponse, or404 } from "../../../page";
import { roomPage } from "../../../rooms";

// a room's card, the image of its page's link previews (<id>.jpg)
export default defineHandler(async (event) => {
  const id = /^(\w+)\.jpg$/.exec(getRouterParam(event, "file")!)?.[1];
  const page = or404(id && (await roomPage(id.toUpperCase())));
  return jpegResponse(await renderRoomCard(page));
});
