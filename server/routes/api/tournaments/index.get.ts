import { defineHandler } from "nitro/h3";
import { startedTournaments } from "../../../tournaments";

export default defineHandler(startedTournaments);
