import { defineHandler } from "nitro/h3";
import { list } from "../../favourites";

// the songs a profile starred, the last first (server/favourites.ts)
export default defineHandler(list);
