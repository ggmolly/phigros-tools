import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import {
  type CatalogSong,
  CUSTOM_LEVELS,
  type CustomSong,
  catalogChapters,
  catalogSongs,
  chapterOfSlug,
  chapterPath,
  customChapters,
  customSongs,
  isCustom,
  songKey,
  songOfKey,
  songPath,
} from "../catalog";
import { type ChartRow, getChartRows } from "../chartStats";
import { chartsOf, mmss } from "../components/chart-overview";
import { Page } from "../components/chrome";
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
  joinSentences,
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
                url: localeUrl(songPath(song), locale),
              })),
            },
          ],
        }),
      ],
    };
  },
  component: ChapterPage,
});

const songsOf = (chapter: string) =>
  [...catalogSongs, ...customSongs].filter((song) => song.chapter === chapter);

const levelsOf = (song: CatalogSong | CustomSong): readonly string[] =>
  isCustom(song) ? CUSTOM_LEVELS : LEVELS;

function sentences(chapter: string, rows: ChartRow[], locale: Locale) {
  const t = messagesOf(locale).chapter;
  const songs = songsOf(chapter);
  const name = (row: ChartRow) => {
    const song = songOfKey(row.song)!;
    return `${song.title} ${levelsOf(song)[row.level]}`;
  };
  const charts = songs.flatMap((song) => chartsOf(song, null).map((chart) => ({ song, chart })));
  // April Fools' SP charts have no level to compare
  const hardest = charts
    .filter(({ chart }) => chart.constant !== "?")
    .reduce<(typeof charts)[number] | undefined>(
      (a, b) => (!a || Number(b.chart.constant) > Number(a.chart.constant) ? b : a),
      undefined,
    );
  const hardestRow =
    hardest &&
    rows.find(
      (row) =>
        row.song === songKey(hardest.song) &&
        levelsOf(hardest.song)[row.level] === hardest.chart.level,
    );
  const densest = rows.length ? rows.reduce((a, b) => (b.peakNps > a.peakNps ? b : a)) : undefined;
  // a song's length is the same in each of its charts: the longest one stands for it
  const lengths = new Map<string, number>();
  for (const row of rows)
    lengths.set(row.song, Math.max(lengths.get(row.song) ?? 0, row.lengthSec));
  const length = [...lengths.values()].reduce((sum, seconds) => sum + seconds, 0);
  return joinSentences(
    [
      t.intro(chapter, songs.length, charts.length),
      hardest &&
        t.hardest(
          `${hardest.song.title} ${hardest.chart.level}`,
          hardest.chart.constant,
          hardestRow?.notes,
        ),
      densest && t.densest(name(densest), densest.peakNps),
      length > 0 && t.length(mmss(length)),
    ],
    locale,
  );
}

function ChapterPage() {
  const { chapter, rows } = Route.useLoaderData();
  const t = useT();
  const locale = useLocale();
  const songs = songsOf(chapter);
  return (
    <Page>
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
          {[...catalogChapters, ...customChapters]
            .filter((other) => other !== chapter)
            .map((other) => (
              <li key={other}>
                <ChapterLink chapter={other} />
              </li>
            ))}
        </ul>
      </section>
    </Page>
  );
}
