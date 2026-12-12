import { existsSync, readFileSync } from "node:fs";
import { defineHandler, getRouterParam, HTTPError } from "nitro/h3";
import { publicReplay, REPLAY_SIGNED } from "../../../../src/coo";
import { holds } from "../../../admin";
import { REPLAY_DIR } from "../../../replays";

// an uploaded replay as the game sent it for admins. anyone else gets only what plays and judges it, ending with
// zeros where the key and signature were, so the game and the site read both the same way
export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id")!;
  const path = `${REPLAY_DIR}/${id}.pigeon`;
  if (!/^[0-9a-f]{64}$/.test(id) || !existsSync(path)) throw HTTPError.status(404);
  const sent = readFileSync(path);
  const admin = await holds(event);
  const data = admin ? sent : Buffer.concat([publicReplay(sent), new Uint8Array(REPLAY_SIGNED)]);
  return new Response(data, {
    headers: {
      "content-type": "application/octet-stream",
      // answers differ by who asks, so Cloudflare keeps none
      "cache-control": admin ? "private, no-store" : "private, max-age=31536000, immutable",
    },
  });
});
