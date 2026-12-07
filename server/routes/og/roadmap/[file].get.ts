import { defineHandler, getRouterParam } from "nitro/h3";
import { renderIdeaCard } from "../../../cards/lead";
import { jpegResponse, or404 } from "../../../page";
import { ideaOf } from "../../../roadmap";

// the card of an idea's link previews and of the bot's reply in its thread: <id>.jpg
export default defineHandler(async (event) => {
  const idea = or404(await ideaOf(getRouterParam(event, "file")!.replace(/\.jpg$/, "")));
  return jpegResponse(await renderIdeaCard(idea), "public, max-age=300");
});
