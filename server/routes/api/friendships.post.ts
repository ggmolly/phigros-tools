import { defineHandler } from "nitro/h3";
import { signedPlayer } from "../../auth";
import { friendships } from "../../friends";

// the friends and requests of the profile a browser is signed in to, as its game shows them (server/friends.ts)
export default defineHandler(async (event) => {
  const { key } = await signedPlayer(event);
  return friendships(key);
});
