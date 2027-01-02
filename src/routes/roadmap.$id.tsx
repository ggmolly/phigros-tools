import { createFileRoute, notFound } from "@tanstack/react-router";
import { Roadmap } from "../components/roadmap";
import { getIdea, getIdeas, getOpen, ideaImage, roadmapSearch } from "../ideas";
import { stageInk } from "../roadmap";
import { headT, pageHead } from "../seo";

// an idea's own page, where the bot's card under its thread leads. link previews show the same card
// (server/cards/lead.tsx), and what players wrote isn't for search engines
export const Route = createFileRoute("/roadmap/$id")({
  validateSearch: roadmapSearch,
  loader: async ({ params }) => {
    const picked = await getIdea({ data: params.id });
    if (!picked) throw notFound();
    const [ideas, open] = await Promise.all([getIdeas({ data: picked.kind }), getOpen()]);
    return { kind: picked.kind, ideas, open, picked };
  },
  head: ({ loaderData, match }) => {
    if (!loaderData) return {};
    const { locale, t } = headT(match);
    const { picked } = loaderData;
    return pageHead({
      title: picked.title,
      description: [
        t.roadmap.stages[picked.stage],
        ...(picked.votes ? [t.roadmap.upvotes(picked.votes)] : []),
        picked.body.replace(/\s+/g, " ").slice(0, 200) || t.roadmap.description,
      ].join(" · "),
      path: `/roadmap/${picked.id}`,
      locale,
      image: ideaImage(picked),
      themeColor: stageInk(picked.kind, picked.stage)[0],
      noindex: true,
    });
  },
  component: () => <Roadmap {...Route.useLoaderData()} search={Route.useSearch()} alone />,
});
