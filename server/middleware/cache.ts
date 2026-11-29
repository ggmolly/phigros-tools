import { getCookie, onResponse } from "nitro/h3";
import { SESSION } from "../session";

// who may keep a page or an answer that doesn't say: a page asked without the session or time zone cookie
// (src/i18n/index.tsx) is everyone's, and Cloudflare keeps it half a minute. Cloudflare keeps what says nothing for hours
const OWN = [SESSION, "tz"];
const SHARED = "public, max-age=0, s-maxage=30, stale-while-revalidate=300";

export default onResponse((response, event) => {
  const { headers } = response;
  const type = headers.get("content-type") ?? "";
  const page = type.startsWith("text/html");
  if (!page && !type.startsWith("application/json")) return;
  headers.append("vary", "Cookie");
  if (headers.has("set-cookie")) return void headers.set("cache-control", "private, no-store");
  if (headers.has("cache-control")) return;
  // an answer is asked again each time, and its ETag spares sending it again (server/middleware/compress.ts)
  if (!page) return void headers.set("cache-control", "private, no-cache");
  const shared =
    response.status === 200 &&
    event.req.method === "GET" &&
    !OWN.some((name) => getCookie(event, name));
  headers.set("cache-control", shared ? SHARED : "private, no-store");
});
