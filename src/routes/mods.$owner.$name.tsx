import { createFileRoute, notFound } from "@tanstack/react-router";
import { BackLink } from "../components/arrow";
import { SiteHeader } from "../components/chrome";
import { ModFacts, ModLinks, ModMedia, Readme } from "../components/mods";
import { useT } from "../i18n";
import { getMod, type Media, modImage } from "../mods";
import { headT, pageHead } from "../seo";

// link previews show the mod's name, author and what its README shows first (server/card.tsx)
export const Route = createFileRoute("/mods/$owner/$name")({
  loader: async ({ params }) => {
    const found = await getMod({ data: `${params.owner}/${params.name}` });
    if (!found) throw notFound();
    return found;
  },
  head: ({ loaderData, match }) => {
    if (!loaderData) return {};
    const { locale } = headT(match);
    const { mod } = loaderData;
    return pageHead({
      title: mod.name,
      description: mod.description,
      path: `/mods/${mod.repo}`,
      locale,
      image: modImage(mod),
    });
  },
  component: ModPage,
});

/** A mod's page, like the game's: what it shows beside its name and what opens it, then its README. */
function ModPage() {
  const { mod, blocks } = Route.useLoaderData();
  const t = useT();
  const p = t.modsPage;
  const shown = blocks.find((block): block is Media => block.kind === "media");
  return (
    <>
      <SiteHeader />
      <main className="app-shell mods-page mod-page">
        <div className="chart-player-bar">
          <BackLink to="/mods">{t.tabs.mods}</BackLink>
        </div>
        <div className="mod-side">
          <section className="panel mod mod-hero">
            {shown && <ModMedia {...shown} slanted />}
            <h1 className="mod-name">{mod.name}</h1>
            <ModFacts mod={mod} dated />
            <p className="mod-text meta">{p.openNote}</p>
            <ModLinks mod={mod} />
          </section>
        </div>
        <section className="panel">
          <Readme blocks={blocks} shown={shown} />
        </section>
      </main>
    </>
  );
}
