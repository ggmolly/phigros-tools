import { defineHandler } from "nitro/h3";
import { signedPlayer } from "../../auth";
import { unlinkProfile } from "../../interactions/users";

export default defineHandler(async (event) => {
  const { key } = await signedPlayer(event);
  await unlinkProfile(key);
  return { linked: null };
});
