import { defineHandler } from "nitro/h3";
import { bans } from "../../punishments";

export default defineHandler(() => bans());
