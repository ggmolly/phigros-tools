import { defineHandler, getRouterParam } from "nitro/h3";
import { renderPlayerCard } from "../../../cards/player";
import { jpegResponse, or404 } from "../../../page";
import { profilePage } from "../../../profiles";

// a player's card, the image of their page's link previews (<id>.jpg)
export default defineHandler(async (event) => {
  const id = /^([0-9a-f]+)\.jpg$/.exec(getRouterParam(event, "file")!)?.[1];
  const profile = or404(id && (await profilePage(id)));
  return jpegResponse(await renderPlayerCard(profile));
});
