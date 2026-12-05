import { defineHandler } from "nitro/h3";
import { signedPlayer } from "../../auth";
import { openChallenges } from "../../challenges";

// the open challenges of the profile a browser is signed in to, sent and received (server/challenges.ts)
export default defineHandler(async (event) => {
  const { key } = await signedPlayer(event);
  return openChallenges(key);
});
