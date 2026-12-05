import { defineHandler, getRouterParam, HTTPError } from "nitro/h3";
import { renderModCard, renderModsCard } from "../../../cards/lead";
import { listedMods } from "../../../mods";
import { jpegResponse } from "../../../page";

// the cards of the mod catalog's link previews: list.jpg for the catalog, <owner>/<name>.jpg for a mod's page
export default defineHandler(async (event) => {
  const path = getRouterParam(event, "path") ?? "";
  const mods = listedMods();
  const mod = mods.find(({ repo }) => path === `${repo}.jpg`);
  if (!mod && path !== "list.jpg") throw HTTPError.status(404);
  return jpegResponse(mod ? await renderModCard(mod) : await renderModsCard(mods));
});
