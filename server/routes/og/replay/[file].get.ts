import { defineHandler, getRouterParam } from "nitro/h3";
import { renderReplayCard } from "../../../cards/chart";
import { fanReplayInfo } from "../../../fancharts";
import { jpegResponse, or404 } from "../../../page";
import { replayInfo } from "../../../replays";

// a replay's card, the image of its page's link previews (<sha256>.jpg)
export default defineHandler(async (event) => {
  const id = /^([0-9a-f]{64})\.jpg$/.exec(getRouterParam(event, "file")!)?.[1];
  const info = or404(id && ((await replayInfo(id)) ?? (await fanReplayInfo(id))));
  return jpegResponse(await renderReplayCard(info));
});
