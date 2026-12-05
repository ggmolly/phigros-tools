import { createFileRoute } from "@tanstack/react-router";
import { DevicesPanel } from "../components/phigrospp";
import { useSave } from "../save-context";
import { headT, pageMeta } from "../seo";

export const Route = createFileRoute("/_tool/devices")({
  // only for a signed-in Phigros++ profile, so kept out of search results
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return {
      meta: pageMeta({
        title: t.tabs.devices,
        description: t.pppPage.description,
        path: "/devices",
        locale,
        noindex: true,
      }),
    };
  },
  component: DevicesRoute,
});

function DevicesRoute() {
  const { loaded, credential } = useSave();
  if (!loaded || !credential) return null; // _tool.tsx redirects to "/" when signed out
  return (
    <div className="tab-panel">
      <DevicesPanel key={credential.playerId} credential={credential} />
    </div>
  );
}
