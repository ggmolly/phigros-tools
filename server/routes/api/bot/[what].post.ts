import { defineHandler } from "nitro/h3";
import { asked } from "../../../bot";

// what the Discord bot asks for by name (ASKED in server/bot.ts), signed by its key
export default defineHandler(asked);
