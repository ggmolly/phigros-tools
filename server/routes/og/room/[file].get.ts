import { defineHandler, getRouterParam, HTTPError } from "nitro/h3";
import { renderRoomCard } from "../../../card";
import { jpegResponse } from "../../../page";
import { roomPage } from "../../../rooms";

// a room's card, the image of its page's link previews (<id>.jpg)
export default defineHandler(async (event) => {
  const id = /^(\w+)\.jpg$/.exec(getRouterParam(event, "file")!)?.[1];
  const page = id && (await roomPage(id.toUpperCase()));
  if (!page) throw HTTPError.status(404);
  const jpeg = await renderRoomCard(page);
  return jpegResponse(jpeg);
});
