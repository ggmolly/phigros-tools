import { createFileRoute, notFound } from "@tanstack/react-router";
import { BackLink } from "../components/arrow";
import { Page } from "../components/chrome";
import { ModFacts, ModLinks, ModMedia, Readme } from "../components/mods";
import { useT } from "../i18n";
import { useLiveData } from "../live";
import {
  everyMod,
  getMod,
  type Listing,
  type Media,
  MODS_PATH,
  modImage,
  modsSource,
  readmePath,
} from "../mods";
import { headT, pageHead } from "../seo";

// link previews show the mod's name, author and what its README shows first (server/cards/)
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

function ModPage() {
  const loaded = Route.useLoaderData();
  const mod = useLiveData(
    modsSource(MODS_PATH),
    loaded.mod,
    (raw: Listing, current) =>
      everyMod(raw).find((listed) => listed.repo === current.repo) ?? current,
  );
  const blocks = useLiveData(modsSource(readmePath(mod.repo)), loaded.blocks);
  const t = useT();
  const shown = blocks.find((block): block is Media => block.kind === "media");
  return (
    <Page className="mods-page mod-page">
      <div className="chart-player-bar">
        <BackLink to="/mods">{t.tabs.mods}</BackLink>
      </div>
      <div className="mod-side">
        <section className="panel mod mod-hero">
          {shown && <ModMedia {...shown} slanted />}
          <h1 className="mod-name">{mod.name}</h1>
          <ModFacts mod={mod} dated />
          <p className="mod-text meta">{t.pppPage.installNote}</p>
          <ModLinks mod={mod} />
        </section>
      </div>
      <section className="panel">
        <Readme blocks={blocks} shown={shown} />
      </section>
    </Page>
  );
}
