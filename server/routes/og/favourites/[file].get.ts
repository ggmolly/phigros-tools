import { defineHandler, getRouterParam } from "nitro/h3";
import { favouritesCard } from "../../../cards/favourites";
import { or404, pngResponse } from "../../../page";
import { profilePage } from "../../../profiles";

// a player's favourites as the bot's /favorites draws them, the image of their page's link previews (<id>.png)
export default defineHandler(async (event) => {
  const id = /^([0-9a-f]+)\.png$/.exec(getRouterParam(event, "file")!)?.[1];
  const profile = or404(id && (await profilePage(id)));
  or404(profile.favourites?.length);
  return pngResponse(await favouritesCard(profile));
});
