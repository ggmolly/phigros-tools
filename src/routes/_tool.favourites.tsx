import { createFileRoute } from "@tanstack/react-router";
import { FavouritesPanel } from "../components/favourites";
import { useSave } from "../save-context";
import { headT, pageMeta } from "../seo";

export const Route = createFileRoute("/_tool/favourites")({
  // only for a signed-in Phigros++ profile, so kept out of search results
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return {
      meta: pageMeta({
        title: t.tabs.favourites,
        description: t.pppPage.description,
        path: "/favourites",
        locale,
        noindex: true,
      }),
    };
  },
  component: FavouritesRoute,
});

function FavouritesRoute() {
  const { loaded, credential } = useSave();
  if (!loaded || !credential) return null; // _tool.tsx redirects to "/" when signed out
  return (
    <div className="tab-panel">
      <FavouritesPanel key={credential.playerId} credential={credential} />
    </div>
  );
}
