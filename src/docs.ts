import { createServerFn } from "@tanstack/react-start";
import { serverFetch } from "nitro/app";
import type { Block } from "./mods";
import { api } from "./plays";
import { DOCS, DOCS_NAME, pageMeta } from "./seo";

interface DocLink {
  slug: string;
  title: string;
  summary: string;
}

export interface Doc {
  title: string;
  summary: string;
  // what a link preview says: its summary, then how it starts or the names it has
  about: string;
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
    meta: pageMeta({
      title,
      description,
      path: path ? `/docs/${path}` : "/docs",
      locale: "en",
      site: DOCS_NAME,
      url,
    }),
    links: [
      { rel: "canonical", href: url },
      { rel: "describedby", type: "text/plain", href: `${DOCS}/llms.txt` },
      ...(path ? [{ rel: "alternate", type: "text/markdown", href: `${url}.md` }] : []),
    ],
  };
}
