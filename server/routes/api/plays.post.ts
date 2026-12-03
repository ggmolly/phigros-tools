import { defineHandler } from "nitro/h3";
import { topics } from "../../../src/topics";
import { signedPlayer } from "../../auth";
import { addPlays } from "../../profiles";
import { announce } from "../../queue";

// a registered player's finished songs, the summaries their game sends for their stats
export default defineHandler(async (event) => {
  const { key, body, found } = await signedPlayer(event);
  const count = await addPlays(key, new TextDecoder().decode(body));
  await announce(topics.player(found.id));
  return { count };
});
