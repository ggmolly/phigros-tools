import { defineHandler } from "nitro/h3";
import { list } from "../../../roadmap";

// the roadmap's ideas of ?kind=, most upvoted first (server/roadmap.ts)
export default defineHandler(list);
