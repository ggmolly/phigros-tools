import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import * as v from "valibot";
import { compareText, searchFold } from "../catalog";
import { Arrow } from "../components/arrow";
import { Page } from "../components/chrome";
import { ModFacts, ModLinks, ModMedia } from "../components/mods";
import { Select } from "../components/primitives";
import { useT } from "../i18n";
import { useLiveData } from "../live";
import { getMods, MODS_PATH, type Mod, modImage, modsSource } from "../mods";
import { headT, pageHead } from "../seo";

const PUBLISH = "https://github.com/ggmolly/PhigrosPlusPlus/wiki/Publishing-a-mod";

// no order keeps the server's, most starred first
const ORDERS: Record<string, (a: Mod, b: Mod) => number> = {
  updated: (a, b) => b.updated.localeCompare(a.updated),
  name: (a, b) => compareText(a.name, b.name),
};

export const Route = createFileRoute("/mods/")({
  validateSearch: v.object({
    q: v.fallback(
      v.optional(
        v.pipe(
          v.string(),
          v.nonEmpty(),
          v.transform((q) => q.slice(0, 100)),
        ),
      ),
      undefined,
    ),
    sort: v.fallback(v.optional(v.picklist(["updated", "name"])), undefined),
  }),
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

function ModsPage() {
  const mods = useLiveData(
    modsSource(MODS_PATH),
    Route.useLoaderData(),
    (raw: { mods: Mod[] }) => raw.mods,
  );
  const { q: search = "", sort = "" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const setFilter = (key: "q" | "sort", value: string) =>
    void navigate({ search: (prev) => ({ ...prev, [key]: value || undefined }), replace: true });
  const t = useT();
  const p = t.modsPage;
  const query = searchFold(search);
  const shown = mods.filter(
    (mod) => !query || searchFold(mod.name, mod.author, mod.description, mod.repo).includes(query),
  );
  if (sort) shown.sort(ORDERS[sort]);
  return (
    <Page className="mods-page">
      <div className="leaderboard-head">
        <div>
          <h1>{t.tabs.mods}</h1>
          <p className="ppp-cta">{p.description}</p>
        </div>
        <a className="btn btn-ghost" href={PUBLISH} target="_blank" rel="noopener noreferrer">
          {p.publish} <Arrow />
        </a>
      </div>
      {mods.length === 0 ? (
        <section className="panel">
          <p className="meta">{p.empty}</p>
        </section>
      ) : (
        <div className="filters">
          <input
            className="field search-field"
            type="search"
            placeholder={p.searchPlaceholder}
            aria-label={p.searchLabel}
            value={search}
            onChange={(e) => setFilter("q", e.target.value)}
          />
          <Select
            label={t.records.sortBy}
            aria-label={p.sortLabel}
            value={sort}
            onChange={(e) => setFilter("sort", e.target.value)}
          >
            <option value="">{p.sortStars}</option>
            <option value="updated">{p.sortUpdated}</option>
            <option value="name">{p.sortName}</option>
          </Select>
        </div>
      )}
      {mods.length > 0 && shown.length === 0 && (
        <section className="panel">
          <p className="meta">{p.noMatch}</p>
        </section>
      )}
      <ul className="mods">
        {shown.map((mod) => (
          <li key={mod.repo}>
            <article className="panel mod">
              {mod.poster && (
                <ModMedia poster={mod.poster} clip={mod.clip} width={640} height={360} slanted />
              )}
              <h2 className="mod-name">
                <Link className="card-link" to="/mods/$owner/$name" params={ownerAndName(mod.repo)}>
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
    </Page>
  );
}

const ownerAndName = (repo: string) => {
  const [owner, name] = repo.split("/") as [string, string];
  return { owner, name };
};
