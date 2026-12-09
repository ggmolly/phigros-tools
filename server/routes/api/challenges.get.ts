import { defineHandler } from "nitro/h3";
import { openChallenges } from "../../challenges";
import { signedIn } from "../../session";

// the open challenges of the profile a browser is signed in to, as the signed POST answers a game
export default defineHandler(async (event) => openChallenges((await signedIn(event)).key));
