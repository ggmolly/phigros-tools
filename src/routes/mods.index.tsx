import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  ButtonLink,
  Card,
  CardBody,
  CardMedia,
  Cards,
  Empty,
  HeaderTitle,
  Input,
} from "judgeline";
import * as v from "valibot";
import { compareText, searchFold } from "../catalog";
import { Page, PageHead } from "../components/chrome";
import { ToCard } from "../components/links";
import { ModFacts, ModLinks, ModMedia } from "../components/mods";
import { Note, Section, Select } from "../components/primitives";
import { useT } from "../i18n";
import { useLiveData } from "../live";
import { everyMod, getMods, MODS_PATH, type Mod, modImage, modsSource } from "../mods";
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
  const mods = useLiveData(modsSource(MODS_PATH), Route.useLoaderData(), everyMod);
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
    <Page>
      <PageHead title={t.tabs.mods} intro={p.description}>
        <ButtonLink look="glass" href={PUBLISH} target="_blank" rel="noopener noreferrer">
          {p.publish}
          <ArrowRight className="size-5" />
        </ButtonLink>
      </PageHead>
      {mods.length > 0 && (
        <div className="mb-4.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <Input
            className="sm:w-72"
            type="search"
            placeholder={p.searchPlaceholder}
            aria-label={p.searchLabel}
            value={search}
            onChange={(e) => setFilter("q", e.target.value)}
          />
          <Select
            label={t.records.sortBy}
            value={sort}
            onChange={(e) => setFilter("sort", e.target.value)}
          >
            <option value="">{p.sortStars}</option>
            <option value="updated">{p.sortUpdated}</option>
            <option value="name">{p.sortName}</option>
          </Select>
        </div>
      )}
      {shown.length === 0 && (
        <Section>
          <Empty>{mods.length ? p.noMatch : p.empty}</Empty>
        </Section>
      )}
      <Cards>
        {shown.map((mod) => (
          <li key={mod.repo}>
            <Card className="animate-rise">
              {mod.poster && (
                <CardMedia>
                  <ModMedia poster={mod.poster} clip={mod.clip} width={640} height={360} slanted />
                </CardMedia>
              )}
              <CardBody>
                <HeaderTitle className="text-3xl">
                  <ToCard to="/mods/$owner/$name" params={ownerAndName(mod.repo)}>
                    {mod.name}
                  </ToCard>
                </HeaderTitle>
                <ModFacts mod={mod} />
                <p className="line-clamp-3">{mod.description}</p>
                <ModLinks mod={mod} />
              </CardBody>
            </Card>
          </li>
        ))}
      </Cards>
      <Note className="mt-4.5">{t.pppPage.installNote}</Note>
    </Page>
  );
}

const ownerAndName = (repo: string) => {
  const [owner, name] = repo.split("/") as [string, string];
  return { owner, name };
};
