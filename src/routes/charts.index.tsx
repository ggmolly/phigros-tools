import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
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
  customBadge,
  customChapters,
  customSongs,
  isCustom,
  searchFold,
  songCover,
  songKey,
} from "../catalog";
import { Arrow } from "../components/arrow";
import { Page } from "../components/chrome";
import { useFavourites } from "../components/favourites";
import { Difficulty, DifficultyFilter, Group, Select, Switch } from "../components/primitives";
import { SongLink, SongTable } from "../components/song-table";
import { useFormat, useT } from "../i18n";
import { LEVELS } from "../modules";
import { useSave } from "../save-context";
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
  const { credential } = useSave();
  const { songs: favourites } = useFavourites(credential);
  const t = useT();
  const format = useFormat();
  const query = searchFold(search);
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
      (!chapter || song.chapter === chapter) &&
      (difficulty === "" || song.constants[Number(difficulty)] != null) &&
      (!onlyFavourites || (!isCustom(song) && !!favourites?.includes(song.id))),
  );
  if (sort) rows.sort(ORDERS[sort]);
  const count = t.charts.count(
    format.number(rows.length),
    format.number(catalogSongs.length + customSongs.length),
  );
  return (
    <Page>
      <section className="panel min-w-0">
        <div className="panel-head">
          <h1 className="panel-title">{t.seo.chartsTitle}</h1>
          <span className="panel-count">{count}</span>
          <nav className="page-links">
            <Link to="/charts/constants" className="btn btn-ghost">
              {t.constants.title} <Arrow />
            </Link>
            <Link to="/rks" className="btn btn-ghost">
              {t.rks.title} <Arrow />
            </Link>
          </nav>
        </div>
        <div className="filters">
          <input
            className="field search-field"
            type="search"
            placeholder={t.charts.searchPlaceholder}
            aria-label={t.charts.searchLabel}
            value={search}
            onChange={(e) => setFilter("q", e.target.value)}
          />
          <Select
            label={t.charts.chapter}
            aria-label={t.charts.chapterFilter}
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
          <DifficultyFilter value={difficulty} onChange={setDifficulty} />
          <Select
            label={t.records.sortBy}
            aria-label={t.charts.sortLabel}
            value={sort}
            onChange={(e) => setFilter("sort", e.target.value)}
          >
            <option value="">{t.charts.order}</option>
            <option value="title">{t.records.sortTitle}</option>
            <option value="artist">{t.charts.sortArtist}</option>
            <option value="hardest">{t.charts.sortHardest}</option>
          </Select>
          {favourites && (
            // biome-ignore lint/a11y/noLabelWithoutControl: the Switch inside is a button, a label passes its clicks to it
            <label className="switch-field">
              <Switch
                checked={onlyFavourites}
                label={t.favourites.filter}
                onChange={setOnlyFavourites}
              />
              {t.favourites.filter}
            </label>
          )}
          <Group label={t.charts.view}>
            {(["", "gallery"] as const).map((option) => (
              <button
                key={option}
                type="button"
                className="seg-option"
                aria-pressed={(view ?? "") === option}
                onClick={() => setFilter("view", option)}
              >
                {option ? t.charts.gallery : t.charts.list}
              </button>
            ))}
          </Group>
        </div>
        {onlyFavourites && favourites?.length === 0 ? (
          <p className="meta">{t.favourites.empty}</p>
        ) : view === "gallery" ? (
          <ul className="gallery" aria-label={t.charts.covers}>
            {rows.map((song) => (
              <li key={songKey(song)}>
                <SongLink song={song} className="gallery-card">
                  <img
                    src={songCover(song, "thumb")}
                    srcSet={`${songCover(song, "thumb")} 256w, ${songCover(song, "full")} 1024w`}
                    sizes="(max-width: 40em) 50vw, 15rem"
                    width={256}
                    height={135}
                    loading="lazy"
                    decoding="async"
                    alt=""
                  />
                  <GalleryInfo song={song} />
                </SongLink>
              </li>
            ))}
            {rows.length === 0 && <li className="meta empty-row">{t.charts.empty}</li>}
          </ul>
        ) : (
          <SongTable songs={rows} caption={count} />
        )}
      </section>
    </Page>
  );
}

function GalleryInfo({ song }: { song: Song }) {
  const t = useT();
  const custom = isCustom(song);
  return (
    <span className="gallery-info">
      <span className="gallery-title">{song.title}</span>
      <span className="gallery-line">{song.artist}</span>
      {song.illustrator && (
        <span className="gallery-line">{t.charts.illustration(song.illustrator)}</span>
      )}
      {custom && (
        <span className="gallery-line">
          <Difficulty level={customBadge(song)} />
          {customBadge(song) === "Custom" && ` ${song.chapter}`}
        </span>
      )}
      {LEVELS.map(
        (level, index) =>
          song.charters[index] && (
            <span key={level} className="gallery-line">
              <Difficulty level={level} /> {song.charters[index]}
            </span>
          ),
      )}
      {custom && song.sp && (
        <span className="gallery-line">
          <Difficulty level="SP" /> {song.sp}
        </span>
      )}
    </span>
  );
}
