import { createFileRoute } from "@tanstack/react-router";
import { FriendsPanel } from "../components/friends";
import { useSave } from "../save-context";
import { headT, pageMeta } from "../seo";

export const Route = createFileRoute("/_tool/friends")({
  // only for a signed-in Phigros++ profile, so kept out of search results
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return {
      meta: pageMeta({
        title: t.tabs.friends,
        description: t.home.features["friends-and-queues"].text,
        path: "/friends",
        locale,
        noindex: true,
      }),
    };
  },
  component: FriendsRoute,
});

function FriendsRoute() {
  const { credential } = useSave();
  if (!credential) return null; // _tool.tsx redirects to "/" when signed out
  return <FriendsPanel key={credential.playerId} credential={credential} />;
}
