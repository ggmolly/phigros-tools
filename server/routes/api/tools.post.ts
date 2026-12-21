import { defineHandler } from "nitro/h3";
import * as v from "valibot";
import { signedJson, signedPlayer } from "../../auth";
import { note } from "../../log";
import { keepDevice } from "../../punishments";
import { text } from "../../socket";

// the game saw a tool reading or changing it from inside (phigrospp.tool on android): kept on the device for admins
const Seen = v.object({ device: text(64), tool: text(32) });

export default defineHandler(async (event) => {
  const { key, body } = await signedPlayer(event);
  const { device, tool } = signedJson(Seen, body);
  await keepDevice(key, device, tool);
  note(event, { tool });
  return {};
});
