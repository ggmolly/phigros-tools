import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { catalogChapters, catalogSong, catalogSongs, chapterOfSlug, chapterPath } from "../catalog";
import { type ChartRow, getChartRows } from "../chartStats";
import { mmss } from "../components/chart-overview";
import { SiteHeader } from "../components/chrome";
import { ChapterLink, SongTable } from "../components/song-table";
import { useLocale, useT } from "../i18n";
import type { Locale } from "../i18n/locales";
import { messagesOf } from "../i18n/messages";
import { LEVELS } from "../modules";
import {
  breadcrumbs,
  chartsImage,
  englishOnlyMeta,
  headT,
  jsonLd,
  localeUrl,
  pageLinks,
  pageMeta,
  SITE_NAME,
} from "../seo";

export const Route = createFileRoute("/charts/chapters/$chapter")({
  loader: async ({ params }) => {
    const chapter = chapterOfSlug(params.chapter);
    if (!chapter) throw notFound();
    return { chapter, rows: await getChartRows({ data: chapter }) };
  },
  head: ({ loaderData, match }) => {
    const { locale, t } = headT(match);
    if (!loaderData) return { meta: [{ name: "robots", content: "noindex" }] };
    const { chapter, rows } = loaderData;
    const path = chapterPath(chapter);
    const songs = songsOf(chapter);
    const description = sentences(chapter, rows, locale);
    return {
      meta: [
        ...pageMeta({
          title: t.chapter.title(chapter),
          description,
          path,
          locale,
          image: chartsImage(locale),
        }),
        ...englishOnlyMeta(locale),
      ],
      links: pageLinks(path, locale, true),
      scripts: [
        jsonLd({
          "@graph": [
            breadcrumbs(
              [
                [SITE_NAME, "/"],
                [t.tabs.charts, "/charts"],
                [chapter, path],
              ],
              locale,
            ),
            {
              "@type": "MusicAlbum",
              name: chapter,
              url: localeUrl(path, locale),
              description,
              numTracks: songs.length,
              track: songs.map((song) => ({
                "@type": "MusicRecording",
                name: song.title,
                byArtist: { "@type": "MusicGroup", name: song.artist },
                url: localeUrl(`/charts/${encodeURIComponent(song.id)}`, locale),
              })),
            },
          ],
        }),
      ],
    };
  },
  component: ChapterPage,
});

const songsOf = (chapter: string) => catalogSongs.filter((song) => song.chapter === chapter);

/** What sets a chapter apart: its size, its hardest and densest charts, how long it plays. */
function sentences(chapter: string, rows: ChartRow[], locale: Locale) {
  const t = messagesOf(locale).chapter;
  const songs = songsOf(chapter);
  const name = (row: { song: string; level: number }) =>
    `${catalogSong(row.song)!.title} ${LEVELS[row.level]}`;
  const constant = (row: { song: string; level: number }) =>
    catalogSong(row.song)!.constants[row.level]!;
  const charts = songs.flatMap((song) =>
    song.constants.flatMap((value, level) => (value == null ? [] : [{ song: song.id, level }])),
  );
  const hardest = charts.reduce((a, b) => (constant(b) > constant(a) ? b : a));
  const hardestRow = rows.find((row) => row.song === hardest.song && row.level === hardest.level);
  const densest = rows.length ? rows.reduce((a, b) => (b.peakNps > a.peakNps ? b : a)) : undefined;
  // a song's length is the same in each of its charts: the longest one stands for it
  const lengths = new Map<string, number>();
  for (const row of rows)
    lengths.set(row.song, Math.max(lengths.get(row.song) ?? 0, row.lengthSec));
  const length = [...lengths.values()].reduce((sum, seconds) => sum + seconds, 0);
  return (
    [
      t.intro(chapter, songs.length, charts.length),
      t.hardest(name(hardest), constant(hardest).toFixed(1), hardestRow?.notes),
      densest && t.densest(name(densest), densest.peakNps),
      length > 0 && t.length(mmss(length)),
    ]
      .filter(Boolean)
      // CJK sentences run on without spaces
      .join(/^(zh|ja)/.test(locale) ? "" : " ")
  );
}

function ChapterPage() {
  const { chapter, rows } = Route.useLoaderData();
  const t = useT();
  const locale = useLocale();
  const songs = songsOf(chapter);
  return (
    <>
      <SiteHeader />
      <main className="app-shell">
        <p className="meta breadcrumb">
          <Link to="/charts">{t.tabs.charts}</Link> / {chapter}
        </p>
        <section className="panel min-w-0 chapter-page">
          <div className="panel-head">
            <h1 className="panel-title">{chapter}</h1>
            <span className="panel-count">{t.chapter.songs(songs.length)}</span>
          </div>
          <p className="meta page-intro">{sentences(chapter, rows, locale)}</p>
          <SongTable songs={songs} caption={chapter} chapters={false} />
        </section>
        <section className="panel song-links">
          <div className="panel-head">
            <h2 className="panel-title">{t.chapter.others}</h2>
          </div>
          <ul>
            {catalogChapters
              .filter((other) => other !== chapter)
              .map((other) => (
                <li key={other}>
                  <ChapterLink chapter={other} />
                </li>
              ))}
          </ul>
        </section>
      </main>
    </>
  );
}
