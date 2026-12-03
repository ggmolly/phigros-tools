import { defineHandler } from "nitro/h3";
import { topics } from "../../../src/topics";
import { signedPlayer } from "../../auth";
import { announce } from "../../queue";
import { dropOffer } from "../../saves";

// the game loaded or declined the save the player sent from the site
export default defineHandler(async (event) => {
  const { found } = await signedPlayer(event);
  await dropOffer(found.id);
  await announce(topics.player(found.id));
  return { ok: true };
});
