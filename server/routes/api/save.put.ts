import { defineHandler } from "nitro/h3";
import { topics } from "../../../src/topics";
import { signedSync } from "../../auth";
import { announce } from "../../queue";
import { storeSave } from "../../saves";

// a registered player's whole save and its summary, replacing the one they sent before
export default defineHandler(async (event) => {
  const { body, found } = await signedSync(event);
  await announce(topics.player(found.id), "save", String(await storeSave(found.id, body)));
  return { ok: true };
});
