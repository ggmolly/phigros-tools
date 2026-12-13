import { defineHandler, getRouterParam } from "nitro/h3";
import { renderIdeaCard } from "../../../cards/lead";
import { or404, pngResponse } from "../../../page";
import { ideaOf } from "../../../roadmap";

// the card of an idea's link previews and of the bot's reply in its thread: <id>.png
export default defineHandler(async (event) => {
  const idea = or404(await ideaOf(getRouterParam(event, "file")!.replace(/\.png$/, "")));
  return pngResponse(await renderIdeaCard(idea), "public, max-age=300");
});
