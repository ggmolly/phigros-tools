import { createServerFn } from "@tanstack/react-start";
import * as v from "valibot";
import { api, CARDS } from "./plays";
import { type Idea, type IdeaRow, type Kind, STAGES } from "./roadmap";
import { SITE } from "./site";

// what the roadmap's pages ask the server (server/roadmap.ts)
export const getIdeas = createServerFn({ method: "GET" })
  .validator((kind: Kind) => kind)
  .handler(async ({ data: kind }) => (await api<IdeaRow[]>(`/api/ideas?kind=${kind}`)) ?? []);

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
  const ideas = await getIdeas({ data: kind });
  return { kind, ideas, picked: ideas[0] ? await getIdea({ data: ideas[0].id }) : null };
}
