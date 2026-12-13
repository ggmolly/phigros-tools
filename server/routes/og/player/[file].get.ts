import { defineHandler, getRouterParam } from "nitro/h3";
import { renderPlayerCard } from "../../../cards/player";
import { or404, pngResponse } from "../../../page";
import { profilePage } from "../../../profiles";

// a player's card, the image of their page's link previews (<id>.png)
export default defineHandler(async (event) => {
  const id = /^([0-9a-f]+)\.png$/.exec(getRouterParam(event, "file")!)?.[1];
  const profile = or404(id && (await profilePage(id)));
  return pngResponse(await renderPlayerCard(profile));
});
