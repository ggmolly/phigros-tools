import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Empty, Input, Search, Select, Star, ToggleButton } from "judgeline";
import { useDeferredValue, useState } from "react";
import * as v from "valibot";
import {
  type CatalogSong,
  type CustomSong,
  canonicalChapter,
  catalogChapters,
  catalogManifest,
  catalogSongs,
  catalogTotal,
  chapterSearchText,
  compareText,
  customChapters,
  customSongs,
  isCustom,
  searchFold,
} from "../catalog";
import { Page } from "../components/chrome";
import { useFavourites } from "../components/favourites";
import { ToMore } from "../components/links";
import { DifficultyFilter, Section } from "../components/primitives";
import { SongGallery, SongTable, ViewToggle } from "../components/song-table";
import { useFormat, useT } from "../i18n";
import {
  breadcrumbs,
  chartsImage,
  headT,
  jsonLd,
  localeUrl,
  pageLinks,
  pageMeta,
  SITE_NAME,
} from "../seo";

export const Route = createFileRoute("/charts/")({
  // filters live in the URL so song pages and artist names can link to a filtered list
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
    chapter: v.fallback(
      v.optional(
        v.pipe(
          v.string(),
          v.transform(canonicalChapter),
          v.check(
            (chapter) => catalogChapters.includes(chapter) || customChapters.includes(chapter),
          ),
        ),
      ),
      undefined,
    ),
    view: v.fallback(v.optional(v.literal("gallery")), undefined),
    sort: v.fallback(v.optional(v.picklist(["title", "artist", "hardest"])), undefined),
  }),
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return {
      meta: pageMeta({
        title: t.seo.chartsTitle,
        description: t.seo.chartsDescription(
          catalogTotal,
          catalogSongs.length,
          catalogChapters.length,
          String(catalogManifest.gameVersion),
        ),
        path: "/charts",
        locale,
        image: chartsImage(locale),
      }),
      links: pageLinks("/charts", locale),
      scripts: [
        jsonLd({
          "@graph": [
            breadcrumbs(
              [
                [SITE_NAME, "/"],
                [t.tabs.charts, "/charts"],
              ],
              locale,
            ),
            {
              "@type": "ItemList",
              name: t.seo.songList,
              itemListElement: catalogSongs.map((song, index) => ({
                "@type": "ListItem",
                position: index + 1,
                url: localeUrl(`/charts/${encodeURIComponent(song.id)}`, locale),
                name: song.title,
              })),
            },
          ],
        }),
      ],
    };
  },
  component: ChartsPage,
});

type Song = CatalogSong | CustomSong;

const hardest = (song: Song) => Math.max(...song.constants.map((constant) => constant ?? 0));

// no order keeps the catalog's, chapter by chapter
const ORDERS: Record<string, (a: Song, b: Song) => number> = {
  title: (a, b) => compareText(a.title, b.title),
  artist: (a, b) => compareText(a.artist, b.artist) || compareText(a.title, b.title),
  hardest: (a, b) => hardest(b) - hardest(a) || compareText(a.title, b.title),
};

function ChartsPage() {
  const { q: search = "", chapter = "", view, sort = "" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const setFilter = (key: "q" | "chapter" | "view" | "sort", value: string) =>
    void navigate({ search: (prev) => ({ ...prev, [key]: value || undefined }), replace: true });
  const [difficulty, setDifficulty] = useState("");
  const [onlyFavourites, setOnlyFavourites] = useState(false);
  const { songs: favourites } = useFavourites();
  const t = useT();
  const format = useFormat();
  // the list follows the filters a moment later, so typing never waits for its rows
  const query = searchFold(useDeferredValue(search));
  const shownChapter = useDeferredValue(chapter);
  const shownDifficulty = useDeferredValue(difficulty);
  const shownFavourites = useDeferredValue(onlyFavourites);
  const rows = [...catalogSongs, ...customSongs].filter(
    (song) =>
      (!query ||
        searchFold(
          song.title,
          song.artist,
          song.illustrator,
          chapterSearchText(song.chapter),
          ...((!isCustom(song) && song.romanized) || []),
        ).includes(query)) &&
      (!shownChapter || song.chapter === shownChapter) &&
      (shownDifficulty === "" || song.constants[Number(shownDifficulty)] != null) &&
      (!shownFavourites || (!isCustom(song) && !!favourites?.includes(song.id))),
  );
  if (sort) rows.sort(ORDERS[sort]);
  const count = t.charts.count(
    format.number(rows.length),
    format.number(catalogSongs.length + customSongs.length),
  );
  return (
    <Page>
      <Section
        level={1}
        title={t.seo.chartsTitle}
        note={count}
        end={
          <nav className="flex flex-wrap gap-2 px-1">
            <ToMore to="/charts/constants">{t.constants.title}</ToMore>
            <ToMore to="/rks">{t.rks.title}</ToMore>
          </nav>
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Input
            className="sm:min-w-64 sm:flex-1"
            type="search"
            placeholder={t.charts.searchPlaceholder}
            aria-label={t.charts.searchLabel}
            value={search}
            onChange={(e) => setFilter("q", e.target.value)}
          />
          <Select
            look="box"
            className="w-64 max-sm:flex-1"
            aria-label={t.charts.chapter}
            value={chapter}
            onChange={(e) => setFilter("chapter", e.target.value)}
          >
            <option value="">{t.charts.allChapters}</option>
            {[...catalogChapters, ...customChapters].map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
          <Select
            look="box"
            className="w-48 max-sm:flex-1"
            aria-label={t.records.sortBy}
            value={sort}
            onChange={(e) => setFilter("sort", e.target.value)}
          >
            <option value="">{t.charts.order}</option>
            <option value="title">{t.records.sortTitle}</option>
            <option value="artist">{t.charts.sortArtist}</option>
            <option value="hardest">{t.charts.sortHardest}</option>
          </Select>
          <DifficultyFilter value={difficulty} onChange={setDifficulty} />
          {favourites && (
            <ToggleButton
              pressed={onlyFavourites}
              aria-label={t.favourites.filter}
              title={t.favourites.filter}
              className="min-h-10 min-w-14 text-white"
              onClick={() => setOnlyFavourites(!onlyFavourites)}
            >
              <Star className={onlyFavourites ? "size-5 fill-current" : "size-5"} />
            </ToggleButton>
          )}
          <ViewToggle
            gallery={view === "gallery"}
            onChange={(gallery) => setFilter("view", gallery ? "gallery" : "")}
          />
        </div>
        {onlyFavourites && favourites?.length === 0 ? (
          <Empty>
            <Star />
            {t.favourites.empty}
          </Empty>
        ) : rows.length === 0 ? (
          <Empty>
            <Search />
            {t.charts.empty}
          </Empty>
        ) : view === "gallery" ? (
          <SongGallery songs={rows} aria-label={t.charts.covers} />
        ) : (
          <SongTable songs={rows} caption={count} />
        )}
      </Section>
    </Page>
  );
}
