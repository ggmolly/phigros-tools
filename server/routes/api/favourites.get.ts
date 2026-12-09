import { defineHandler } from "nitro/h3";
import { favourites } from "../../favourites";
import { signedIn } from "../../session";

// the favourites of the profile a browser is signed in to, as the signed POST answers a game
export default defineHandler(async (event) => favourites((await signedIn(event)).key));
