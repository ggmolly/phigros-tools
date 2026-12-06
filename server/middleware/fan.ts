import { defineHandler } from "nitro/h3";
import { FAN_DIR } from "../fancharts";
import { serveFile } from "../files";

// what the site keeps of a fan chart for its player (`keep` in server/fancharts.ts), under the sha512 of its file
const FAN_FILES = /^\/fan\/[0-9a-f]{128}(?:\.phc|\/(?:song\.webm|cover\.jpg|tex-\d+\.png))$/;

export default defineHandler((event) => {
  const { pathname } = new URL(event.req.url);
  if (event.req.method === "GET" && FAN_FILES.test(pathname))
    return serveFile(FAN_DIR, pathname.slice("/fan/".length), event.req, true);
});
