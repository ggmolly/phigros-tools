import { defineHandler } from "nitro/h3";
import { signedPlayer } from "../../auth";
import { createInvite } from "../../devices";

// a code another device types to join the signing device's profile: { code, expires }
export default defineHandler(async (event) => {
  const { key } = await signedPlayer(event);
  return createInvite(key);
});
