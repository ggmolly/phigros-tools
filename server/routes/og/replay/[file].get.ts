import { defineHandler, getRouterParam, HTTPError } from "nitro/h3";
import { renderReplayCard } from "../../../card";
import { jpegResponse } from "../../../page";
import { replayInfo } from "../../../replays";

// a replay's card, the image of its page's link previews (<sha256>.jpg)
export default defineHandler(async (event) => {
  const id = /^([0-9a-f]{64})\.jpg$/.exec(getRouterParam(event, "file")!)?.[1];
  const info = id && (await replayInfo(id));
  if (!info) throw HTTPError.status(404);
  const jpeg = await renderReplayCard(info);
  return jpegResponse(jpeg);
});
