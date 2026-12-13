import { defineHandler, getRouterParam, HTTPError } from "nitro/h3";
import { renderModCard, renderModsCard } from "../../../cards/lead";
import { listedMods } from "../../../mods";
import { pngResponse } from "../../../page";

// the cards of the mod catalog's link previews: list.png for the catalog, <owner>/<name>.png for a mod's page
export default defineHandler(async (event) => {
  const path = getRouterParam(event, "path") ?? "";
  const mods = listedMods();
  const mod = mods.find(({ repo }) => path === `${repo}.png`);
  if (!mod && path !== "list.png") throw HTTPError.status(404);
  return pngResponse(mod ? await renderModCard(mod) : await renderModsCard(mods));
});
