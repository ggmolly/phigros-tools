import { defineHandler } from "nitro/h3";
import { open } from "../../../roadmap";

// how many ideas of each forum are still open
export default defineHandler(open);
