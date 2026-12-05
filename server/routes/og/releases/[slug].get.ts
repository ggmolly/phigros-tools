import { defineHandler, getRouterParam } from "nitro/h3";
import { renderReleaseCard } from "../../../cards/lead";
import { jpegResponse, or404 } from "../../../page";
import { notes } from "../../../releases";

// the card of a release note's link previews: <slug>.jpg
export default defineHandler(async (event) => {
  const file = getRouterParam(event, "slug");
  const note = or404((await notes()).find(({ slug }) => file === `${slug}.jpg`));
  return jpegResponse(await renderReleaseCard(note));
});
