import { definePlugin } from "nitro";
import { consume } from "../live";

// the caches follow the broker from the start (server/cache.ts), and again soon after it was lost
export default definePlugin(() => {
  consume();
  setInterval(consume, 5000);
});
