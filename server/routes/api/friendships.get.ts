import { defineHandler } from "nitro/h3";
import { friendships } from "../../friends";
import { signedIn } from "../../session";

// the friends and requests of the profile a browser is signed in to, as the signed POST answers a game
export default defineHandler(async (event) => friendships((await signedIn(event)).key));
