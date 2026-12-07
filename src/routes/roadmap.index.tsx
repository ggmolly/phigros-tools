import { createFileRoute } from "@tanstack/react-router";
import { Roadmap } from "../components/roadmap";
import { loadRoadmap, roadmapSearch } from "../ideas";
import { headT, pageHead } from "../seo";

export const Route = createFileRoute("/roadmap/")({
  validateSearch: roadmapSearch,
  loader: () => loadRoadmap("suggestions"),
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return pageHead({
      title: t.roadmap.title,
      description: t.roadmap.description,
      path: "/roadmap",
      locale,
    });
  },
  component: () => <Roadmap {...Route.useLoaderData()} search={Route.useSearch()} />,
});
