import { definePlugin } from "nitro";
import { consume } from "../live";

// the caches follow the broker from the start (server/cache.ts), and again once it's back after being lost
export default definePlugin(() => consume());
