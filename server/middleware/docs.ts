import { defineHandler } from "nitro/h3";
import { markdown } from "../docs";

// llms.txt and the pages as Markdown, on the docs' own host only (src/router.tsx)
export default defineHandler((event) => {
  const { hostname, pathname } = new URL(event.req.url);
  if (!hostname.startsWith("docs.")) return;
  const text = markdown.get(pathname.slice(1));
  if (text === undefined) return;
  return new Response(text, {
    headers: {
      "content-type": `text/${pathname.endsWith(".md") ? "markdown" : "plain"}; charset=utf-8`,
      "cache-control": "public, max-age=3600",
    },
  });
});
