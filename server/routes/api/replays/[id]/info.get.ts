import { defineHandler, getRouterParam } from "nitro/h3";
import { fanReplayInfo } from "../../../../fancharts";
import { or404 } from "../../../../page";
import { replayInfo } from "../../../../replays";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id")!;
  return or404((await replayInfo(id)) ?? (await fanReplayInfo(id)));
});
