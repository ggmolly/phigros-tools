import { defineHandler } from "nitro/h3";
import { listDevices } from "../../devices";
import { signedIn } from "../../session";

// the devices of the profile a browser is signed in to, as the signed POST answers a game
export default defineHandler(async (event) => {
  const { key, device } = await signedIn(event);
  return listDevices(key, device);
});
