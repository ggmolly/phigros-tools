import { defineHandler } from "nitro/h3";
import { change } from "../../favourites";

// stars songs or takes their stars away, a change per line, then answers the list (server/favourites.ts)
export default defineHandler(change);
