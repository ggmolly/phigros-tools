import { defineHandler, getRouterParam } from "nitro/h3";
import { or404 } from "../../../../page";
import { profilePage } from "../../../../profiles";

// a player's page, unlisted ones too: their link is how they're found
export default defineHandler(async (event) =>
  or404(await profilePage(getRouterParam(event, "id")!)),
);
