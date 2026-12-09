import { defineHandler } from "nitro/h3";
import { votedBy } from "../../../roadmap";
import { signedIn } from "../../../session";

// the ideas the signed-in browser's profile upvoted, as the signed POST answers a game
export default defineHandler(async (event) => votedBy((await signedIn(event)).key));
