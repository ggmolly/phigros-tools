import { defineHandler } from "nitro/h3";
import { signedPlayer } from "../../auth";
import { listDevices } from "../../devices";

// the keys signed in to the signing device's profile
export default defineHandler(async (event) => {
  const { key, device } = await signedPlayer(event);
  return listDevices(key, device);
});
