import { createServerFn } from "@tanstack/react-start";
import { serverFetch } from "nitro/app";
import type { Block } from "./mods";
import { api } from "./plays";
import { DOCS, pageMeta, SITE_NAME } from "./seo";

interface DocLink {
  slug: string;
  title: string;
  summary: string;
}

export interface Doc {
  title: string;
  summary: string;
  blocks: Block[];
}

export interface Docs {
  groups: { title: string; pages: DocLink[] }[];
  symbols: { name: string; page: string; anchor: string }[];
}

export const getDocs = createServerFn({ method: "GET" }).handler(async () => {
  const response = await serverFetch("/api/docs");
  return (await response.json()) as Docs;
});

export const getDoc = createServerFn({ method: "GET" })
  .validator((path: string) => path)
  .handler(async ({ data: path }) => {
    return api<Doc>(`/api/docs?page=${encodeURIComponent(path)}`);
  });

export function docsHead(title: string, description: string, path: string) {
  const url = path ? `${DOCS}/${path}` : DOCS;
  return {
    meta: pageMeta({ title: SITE_NAME, description, path: "/", locale: "en" }).map((entry) =>
      "title" in entry
        ? { title: `${title} · Phigros++ docs` }
        : entry.property === "og:title"
          ? { ...entry, content: title }
          : entry.property === "og:url"
            ? { ...entry, content: url }
            : entry,
    ),
    links: [
      { rel: "canonical", href: url },
      { rel: "describedby", type: "text/plain", href: `${DOCS}/llms.txt` },
      ...(path ? [{ rel: "alternate", type: "text/markdown", href: `${url}.md` }] : []),
    ],
  };
}
