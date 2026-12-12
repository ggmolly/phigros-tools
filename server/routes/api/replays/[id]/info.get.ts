import { defineHandler, getRouterParam } from "nitro/h3";
import { holds } from "../../../../admin";
import { fanReplayInfo } from "../../../../fancharts";
import { or404 } from "../../../../page";
import { replayInfo } from "../../../../replays";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id")!;
  const info = or404((await replayInfo(id)) ?? (await fanReplayInfo(id)));
  // the mods a player has installed are only for admins, as in the replay file
  return (await holds(event)) ? info : { ...info, skin: "" };
});
