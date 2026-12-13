import { defineHandler, getRouterParam } from "nitro/h3";
import { renderReleaseCard } from "../../../cards/lead";
import { or404, pngResponse } from "../../../page";
import { notes } from "../../../releases";

// the card of a release note's link previews: <slug>.png
export default defineHandler(async (event) => {
  const file = getRouterParam(event, "slug");
  const note = or404((await notes()).find(({ slug }) => file === `${slug}.png`));
  return pngResponse(await renderReleaseCard(note));
});
