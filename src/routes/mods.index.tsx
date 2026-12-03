import { createFileRoute, Link } from "@tanstack/react-router";
import { Arrow } from "../components/arrow";
import { SiteHeader } from "../components/chrome";
import { ModFacts, ModLinks, ModMedia } from "../components/mods";
import { useT } from "../i18n";
import { getMods, modImage } from "../mods";
import { headT, pageHead } from "../seo";

const PUBLISH = "https://github.com/ggmolly/PhigrosPlusPlus/wiki/Publishing-a-mod";

export const Route = createFileRoute("/mods/")({
  loader: () => getMods(),
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return pageHead({
      title: t.tabs.mods,
      description: t.modsPage.description,
      path: "/mods",
      locale,
      image: modImage(),
    });
  },
  component: ModsPage,
});

/** The Phigros++ mod catalog, as the game's Mods tab lists it: a row per mod, its clip on the game's slant. */
function ModsPage() {
  const mods = Route.useLoaderData();
  const t = useT();
  const p = t.modsPage;
  return (
    <>
      <SiteHeader />
      <main className="app-shell mods-page">
        <div className="leaderboard-head">
          <div>
            <h1>{t.tabs.mods}</h1>
            <p className="ppp-cta">{p.description}</p>
          </div>
          <a className="btn btn-ghost" href={PUBLISH} target="_blank" rel="noopener noreferrer">
            {p.publish} <Arrow />
          </a>
        </div>
        {mods.length === 0 && (
          <section className="panel">
            <p className="meta">{p.empty}</p>
          </section>
        )}
        <ul className="mods">
          {mods.map((mod) => (
            <li key={mod.repo}>
              <article className="panel mod">
                {mod.poster && (
                  <ModMedia poster={mod.poster} clip={mod.clip} width={640} height={360} slanted />
                )}
                <h2 className="mod-name">
                  <Link
                    className="card-link"
                    to="/mods/$owner/$name"
                    params={ownerAndName(mod.repo)}
                  >
                    {mod.name}
                  </Link>
                </h2>
                <ModFacts mod={mod} />
                <p className="mod-text">{mod.description}</p>
                <ModLinks mod={mod} />
              </article>
            </li>
          ))}
        </ul>
        <p className="footnote">{t.pppPage.installNote}</p>
      </main>
    </>
  );
}

const ownerAndName = (repo: string) => {
  const [owner, name] = repo.split("/") as [string, string];
  return { owner, name };
};
