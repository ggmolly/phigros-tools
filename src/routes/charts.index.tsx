import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import * as v from "valibot";
import {
  canonicalChapter,
  catalogChapters,
  catalogChartTotals,
  catalogManifest,
  catalogSongs,
  chapterSearchText,
  searchFold,
} from "../catalog";
import { Arrow } from "../components/arrow";
import { SiteHeader } from "../components/chrome";
import { useFavourites } from "../components/favourites";
import { Difficulty, DifficultyFilter, Switch } from "../components/primitives";
import { SongTable } from "../components/song-table";
import { gameFile } from "../game";
import { useFormat, useT } from "../i18n";
import { LEVELS } from "../modules";
import { useSave } from "../save-context";
import { breadcrumbs, chartsImage, headT, jsonLd, localeUrl, pageLinks, pageMeta } from "../seo";

export const Route = createFileRoute("/charts/")({
  // Filters live in the URL, so song pages and artist names can link straight to a filtered list.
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
          v.check((chapter) => catalogChapters.includes(chapter)),
        ),
      ),
      undefined,
    ),
    view: v.fallback(v.optional(v.literal("gallery")), undefined),
  }),
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return {
      meta: pageMeta({
        title: t.seo.chartsTitle,
        description: t.seo.chartsDescription(
          catalogChartTotals.reduce((sum, total) => sum + total, 0),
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
                ["Phigros Tools", "/"],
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

function ChartsPage() {
  const { q: search = "", chapter = "", view } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const setFilter = (key: "q" | "chapter" | "view", value: string) =>
    void navigate({ search: (prev) => ({ ...prev, [key]: value || undefined }), replace: true });
  const [difficulty, setDifficulty] = useState("");
  const [onlyFavourites, setOnlyFavourites] = useState(false);
  const { credential } = useSave();
  const { songs: favourites } = useFavourites(credential);
  const t = useT();
  const format = useFormat();
  const query = searchFold(search);
  const rows = catalogSongs.filter(
    (song) =>
      (!query ||
        searchFold(
          song.title,
          song.artist,
          song.illustrator,
          chapterSearchText(song.chapter),
          ...(song.romanized ?? []),
        ).includes(query)) &&
      (!chapter || song.chapter === chapter) &&
      (difficulty === "" || song.constants[Number(difficulty)] != null) &&
      (!onlyFavourites || !!favourites?.includes(song.id)),
  );
  const count = t.charts.count(format.number(rows.length), format.number(catalogSongs.length));
  return (
    <>
      <SiteHeader />
      <main className="app-shell">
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
            <label className="select">
              <span className="select-label">{t.charts.chapter}</span>
              <select
                className="select-field"
                aria-label={t.charts.chapterFilter}
                value={chapter}
                onChange={(e) => setFilter("chapter", e.target.value)}
              >
                <option value="">{t.charts.allChapters}</option>
                {catalogChapters.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <DifficultyFilter value={difficulty} onChange={setDifficulty} />
            {favourites && (
              <span className="switch-field">
                <Switch
                  checked={onlyFavourites}
                  label={t.favourites.filter}
                  onChange={setOnlyFavourites}
                />
                {t.favourites.filter}
              </span>
            )}
            {/* biome-ignore lint/a11y/useSemanticElements: same button group as DifficultyFilter. */}
            <div className="seg" role="group" aria-label={t.charts.view}>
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
            </div>
          </div>
          {onlyFavourites && favourites?.length === 0 && (
            <p className="meta">{t.favourites.empty}</p>
          )}
          {view === "gallery" ? (
            <ul className="gallery" aria-label={t.charts.covers}>
              {rows.map((song) => (
                <li key={song.id}>
                  <Link to="/charts/$id" params={{ id: song.id }} className="gallery-card">
                    <img
                      src={gameFile(`/covers/${song.id}.thumb.avif`)}
                      srcSet={`${gameFile(`/covers/${song.id}.thumb.avif`)} 256w, ${gameFile(`/covers/${song.id}.avif`)} 1024w`}
                      sizes="(max-width: 40em) 50vw, 15rem"
                      width={256}
                      height={135}
                      loading="lazy"
                      decoding="async"
                      alt=""
                    />
                    <span className="gallery-info">
                      <span className="gallery-title">{song.title}</span>
                      <span className="gallery-line">{song.artist}</span>
                      {song.illustrator && (
                        <span className="gallery-line">
                          {t.charts.illustration(song.illustrator)}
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
                    </span>
                  </Link>
                </li>
              ))}
              {rows.length === 0 && <li className="meta empty-row">{t.charts.empty}</li>}
            </ul>
          ) : (
            <SongTable songs={rows} caption={count} />
          )}
        </section>
      </main>
    </>
  );
}
