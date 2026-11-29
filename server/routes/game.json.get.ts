import { defineHandler, getQuery } from "nitro/h3";
import { game } from "../../src/game";
import { encoding } from "../files";
import { gameJson } from "../game";

// what the browser knows of the game (src/client.tsx), kept for good once asked for by its version
export default defineHandler((event) => {
  const format = encoding(event.req.headers.get("accept-encoding") ?? "", ["br", "gzip"] as const);
  return new Response(format ? gameJson[format] : gameJson.json, {
    headers: {
      "content-type": "application/json",
      ...(format && { "content-encoding": format }),
      vary: "Accept-Encoding",
      "cache-control":
        getQuery(event).v === game().version ? "public, max-age=31536000, immutable" : "no-cache",
    },
  });
});
