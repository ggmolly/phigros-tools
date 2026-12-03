import { defineHandler } from "nitro/h3";
import { signedPlayer } from "../../auth";
import { storeSave } from "../../saves";

// a save sent from the site for the player's game to offer, packed like the game uploads its own
export default defineHandler(async (event) => {
  const { body, found } = await signedPlayer(event);
  await storeSave(found.id, body, "offers");
  return { ok: true };
});
