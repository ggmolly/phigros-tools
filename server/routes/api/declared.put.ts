import { defineHandler } from "nitro/h3";
import { topics } from "../../../src/topics";
import { signedPlayer } from "../../auth";
import { announce } from "../../queue";
import { declareRecords } from "../../records";

// the records a registered player typed on the site to rebuild their save, marked declared: they count nowhere
export default defineHandler(async (event) => {
  const { key, body, found } = await signedPlayer(event);
  const count = await declareRecords(key, new TextDecoder().decode(body));
  await announce(topics.player(found.id));
  return { count };
});
