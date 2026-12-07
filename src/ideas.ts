import { createServerFn } from "@tanstack/react-start";
import * as v from "valibot";
import { api, CARDS } from "./plays";
import { type Idea, type IdeaRow, type Kind, type Open, STAGES } from "./roadmap";
import { SITE } from "./site";

// what the roadmap's pages ask the server (server/roadmap.ts)
export const getIdeas = createServerFn({ method: "GET" })
  .validator((kind: Kind) => kind)
  .handler(async ({ data: kind }) => (await api<IdeaRow[]>(`/api/ideas?kind=${kind}`)) ?? []);

export const getOpen = createServerFn({ method: "GET" }).handler(
  async () => (await api<Open>("/api/ideas/open")) ?? { suggestions: 0, bugs: 0 },
);

export const getIdea = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(({ data: id }) => api<Idea>(`/api/ideas/${encodeURIComponent(id)}`));

export const ideaImage = (idea: IdeaRow) => ({
  url: `${SITE}/og/roadmap/${idea.id}.jpg`,
  ...CARDS.replay,
  alt: `${idea.title}, by ${idea.by.name}`,
});

// what narrows the list, kept in the address from one idea to the next
export const roadmapSearch = v.object({
  stage: v.fallback(v.optional(v.picklist([...STAGES.suggestions, ...STAGES.bugs])), undefined),
  q: v.fallback(v.optional(v.pipe(v.string(), v.nonEmpty())), undefined),
});
export type RoadmapSearch = v.InferOutput<typeof roadmapSearch>;

// a forum's ideas with its first one read beside them
export async function loadRoadmap(kind: Kind) {
  const [ideas, open] = await Promise.all([getIdeas({ data: kind }), getOpen()]);
  return { kind, ideas, open, picked: ideas[0] ? await getIdea({ data: ideas[0].id }) : null };
}
