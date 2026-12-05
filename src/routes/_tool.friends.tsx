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
        description: t.pppPage.description,
        path: "/friends",
        locale,
        noindex: true,
      }),
    };
  },
  component: FriendsRoute,
});

function FriendsRoute() {
  const { loaded, credential } = useSave();
  if (!loaded || !credential) return null; // _tool.tsx redirects to "/" when signed out
  return (
    <div className="tab-panel">
      <FriendsPanel key={credential.playerId} credential={credential} />
    </div>
  );
}
