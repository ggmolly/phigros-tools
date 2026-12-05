import { defineHandler, getRouterParam } from "nitro/h3";
import { or404 } from "../../../../page";
import { replayInfo } from "../../../../replays";

export default defineHandler(async (event) =>
  or404(await replayInfo(getRouterParam(event, "id")!)),
);
