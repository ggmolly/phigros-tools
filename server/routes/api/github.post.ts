import { createHmac, timingSafeEqual } from "node:crypto";
import { assertBodySize, defineHandler, HTTPError } from "nitro/h3";
import { config } from "../../config";
import { queueReleases } from "../../queue";

const ACTIONS = ["published", "released", "edited", "deleted"];

// GitHub's webhook of ggmolly/PhigrosPlusPlus: a release that changed is read by the worker at once
export default defineHandler(async (event) => {
  const secret = config.github_webhook_secret;
  if (!secret) throw HTTPError.status(404);
  assertBodySize(event, 1024 * 1024);
  const body = await event.req.text();
  const expected = Buffer.from(`sha256=${createHmac("sha256", secret).update(body).digest("hex")}`);
  const sent = Buffer.from(event.req.headers.get("x-hub-signature-256") ?? "");
  if (expected.length !== sent.length || !timingSafeEqual(expected, sent))
    throw HTTPError.status(401);
  if (
    event.req.headers.get("x-github-event") === "release" &&
    ACTIONS.includes(JSON.parse(body).action)
  )
    await queueReleases();
  return new Response(null, { status: 204 });
});
