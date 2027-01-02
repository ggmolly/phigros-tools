import { createFileRoute } from "@tanstack/react-router";
import { Roadmap } from "../components/roadmap";
import { loadRoadmap, roadmapSearch } from "../ideas";
import { headT, pageHead } from "../seo";

export const Route = createFileRoute("/roadmap/bugs")({
  validateSearch: roadmapSearch,
  loader: () => loadRoadmap("bugs"),
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return pageHead({
      title: t.roadmap.kinds.bugs,
      description: t.roadmap.bugsDescription,
      path: "/roadmap/bugs",
      locale,
    });
  },
  component: () => <Roadmap {...Route.useLoaderData()} search={Route.useSearch()} />,
});
