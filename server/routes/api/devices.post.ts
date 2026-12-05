import { defineHandler } from "nitro/h3";
import { signedPlayer } from "../../auth";
import { listDevices } from "../../devices";

export default defineHandler(async (event) => {
  const { key, device } = await signedPlayer(event);
  return listDevices(key, device);
});
