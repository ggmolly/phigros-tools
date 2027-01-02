import { createFileRoute, notFound } from "@tanstack/react-router";
import { Page } from "../components/chrome";
import { ToBack } from "../components/links";
import { ModFacts, ModLinks, ModMedia, Reading, Readme } from "../components/mods";
import { Section } from "../components/primitives";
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
      description: [mod.description, mod.author, mod.version].join(" · "),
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
    <Page>
      <ToBack to="/mods" className="mx-1 mb-4">
        {t.tabs.mods}
      </ToBack>
      <Reading
        side={
          <Section className="grid gap-2.5">
            {shown && <ModMedia {...shown} slanted />}
            <h1 className="wrap-anywhere mt-1 text-4xl">{mod.name}</h1>
            <ModFacts mod={mod} dated />
            <p className="text-dim">{t.pppPage.installNote}</p>
            <ModLinks mod={mod} />
          </Section>
        }
      >
        <Section>
          <Readme blocks={blocks} shown={shown} />
        </Section>
      </Reading>
    </Page>
  );
}
