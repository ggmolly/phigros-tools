import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  type CatalogSong,
  canonicalSongId,
  catalogSong,
  catalogSongs,
  chapterPath,
  songLevels,
} from "../catalog";
import { type ChartStats, getSongDetails } from "../chartStats";
import { Arrow } from "../components/arrow";
import { ChartGlance, chartsOf, mmss } from "../components/chart-overview";
import { SiteHeader } from "../components/chrome";
import { FavouriteStar } from "../components/favourites";
import { PlayCells, PlayHeadings, PlaysFrom } from "../components/plays";
import { Difficulty, Rank, score7 } from "../components/primitives";
import { ChapterLink } from "../components/song-table";
import { gameFile } from "../game";
import { useT } from "../i18n";
import type { Locale } from "../i18n/locales";
import { type Messages, messagesOf } from "../i18n/messages";
import { calculateRanking } from "../metrics";
import { LEVELS, type LevelName } from "../modules";
import { getChartPlays, type Play } from "../plays";
import { useSave } from "../save-context";
import {
  breadcrumbs,
  englishOnlyMeta,
  headT,
  jsonLd,
  localeUrl,
  pageLinks,
  pageMeta,
  SITE,
} from "../seo";

/** Stat key + formatter (+ whether it has a "(?)" explanation) for the chart-stats table; every field comes from the game's own chart files (see scripts/build-chart-stats.ts). */
const STAT_ROWS: [
  keyof Messages["song"]["stats"],
  (s: ChartStats, t: Messages) => string,
  boolean?,
][] = [
  ["notes", (s) => String(s.notes)],
  ["tap", (s) => String(s.tap)],
  ["drag", (s) => String(s.drag)],
  ["hold", (s) => String(s.hold)],
  ["flick", (s) => String(s.flick)],
  ["length", (s) => mmss(s.lengthSec)],
  ["bpm", (s) => (s.bpmMin === s.bpmMax ? String(s.bpm) : `${s.bpmMin}–${s.bpmMax}`)],
  ["avgDensity", (s) => `${s.avgNps.toFixed(1)}/s`, true],
  ["peakDensity", (s) => `${s.peakNps}/s`, true],
  ["longestGap", (s) => `${s.longestGapSec.toFixed(1)}s`, true],
  [
    "holdTime",
    (s) =>
      `${mmss(s.holdSec)} (${s.lengthSec > 0 ? Math.round((s.holdSec / s.lengthSec) * 100) : 0}%)`,
    true,
  ],
  ["chords", (s) => String(s.chordCount), true],
  [
    "largestChord",
    (s, t) => (s.maxChord === 1 ? t.song.chordOne : t.song.chordMany)(s.maxChord),
    true,
  ],
  ["notesPerLine", (s) => (s.notes / s.lines).toFixed(1), true],
  ["judgeLines", (s) => String(s.lines), true],
  ["aboveBelow", (s) => `${s.above} / ${s.below}`, true],
  ["speedChanges", (s) => String(s.speedChanges), true],
  ["scrollSpeed", (s) => `${s.speedMin}×–${s.speedMax}×`, true],
  ["motionEvents", (s) => String(s.motionEvents), true],
];
/** The rows that start a group of the table: timing, chords, judge lines. */
const GROUP_STARTS = new Set(["length", "chords", "notesPerLine"]);

/** "a", "a and b", "a, b and c", in the page's language. */
const list = (items: string[], locale: Locale) =>
  new Intl.ListFormat(locale, { type: "conjunction" }).format(items);

/**
 * A few natural sentences about a song for search snippets and link previews: who made it, where it's
 * from, which difficulties exist and who charted them, and what its hardest chart is like.
 */
function sentences(
  song: CatalogSong,
  songStats: (ChartStats | null)[] | null,
  locale: Locale,
): string {
  const t = messagesOf(locale).seo;
  const levels = LEVELS.flatMap((level, index) =>
    song.constants[index] == null ? [] : [{ level, index, constant: song.constants[index]! }],
  );
  const byCharter = new Map<string, string[]>();
  for (const { level, index } of levels) {
    const charter = song.charters[index]?.trim();
    if (charter) byCharter.set(charter, [...(byCharter.get(charter) ?? []), level]);
  }
  const charters =
    byCharter.size === 1
      ? t.allChartedBy([...byCharter.keys()][0]!)
      : byCharter.size > 1
        ? t.chartedBy(
            list(
              [...byCharter].map(([name, charted]) => `${name} (${charted.join("/")})`),
              locale,
            ),
          )
        : "";
  const hardest = levels.at(-1);
  const stats = hardest && songStats?.[hardest.index];
  const bpm =
    stats && (stats.bpmMin === stats.bpmMax ? `${stats.bpm}` : `${stats.bpmMin}–${stats.bpmMax}`);
  const chartList = list(
    levels.map(({ level, constant }) => `${level} ${constant.toFixed(1)}`),
    locale,
  );
  return (
    [
      t.songIntro(song.title, song.artist, song.chapter),
      levels.length === 1
        ? t.oneChart(chartList, charters)
        : t.nCharts(levels.length, chartList, charters),
      stats &&
        t.hardest(hardest.level, stats.notes.toLocaleString(locale), mmss(stats.lengthSec), bpm!),
      song.illustrator && t.coverBy(song.illustrator),
    ]
      .filter(Boolean)
      // CJK sentences run on without spaces.
      .join(/^(zh|ja)/.test(locale) ? "" : " ")
  );
}

const TOP_PLAYS = 1;

const songPath = (song: CatalogSong) => `/charts/${encodeURIComponent(song.id)}`;

export const Route = createFileRoute("/charts/$id")({
  loader: async ({ params }) => {
    const song = catalogSong(params.id);
    if (!song) throw notFound(); // a real 404, not a 200 "not found" page
    const [details, ...rankings] = await Promise.all([
      getSongDetails({ data: params.id }),
      ...songLevels(song.id).map((level) =>
        getChartPlays({ data: { song: song.id, level, page: 1, board: 0 } }),
      ),
    ]);
    const tops = songLevels(song.id).map((level, index) => ({
      level,
      plays: rankings[index]!.plays.slice(0, TOP_PLAYS),
    }));
    return { ...details, tops };
  },
  head: ({ params, loaderData, match }) => {
    const { locale, t } = headT(match);
    const song = catalogSong(params.id);
    if (!song)
      return {
        meta: [
          ...pageMeta({
            title: t.seo.songNotFound,
            description: t.seo.songNotFoundDescription,
            path: "/charts",
            locale,
          }),
          { name: "robots", content: "noindex" },
        ],
      };
    const title = `${song.title} — ${song.artist}`;
    const image = gameFile(`${SITE}/covers/${encodeURIComponent(song.id)}.og.jpg`);
    const description = sentences(song, loaderData?.stats ?? null, locale);
    return {
      meta: [
        ...pageMeta({
          title,
          description,
          path: songPath(song),
          locale,
          type: "music.song",
          themeColor: loaderData?.themeColor,
          image: {
            url: image,
            width: 1024,
            height: 540,
            alt: song.illustrator
              ? t.seo.coverAltBy(song.title, song.illustrator)
              : t.seo.coverAlt(song.title),
          },
        }),
        ...englishOnlyMeta(locale),
      ],
      links: pageLinks(songPath(song), locale, true),
      scripts: [
        jsonLd({
          "@graph": [
            breadcrumbs(
              [
                ["Phigros Tools", "/"],
                [t.tabs.charts, "/charts"],
                [song.title, songPath(song)],
              ],
              locale,
            ),
            {
              "@type": "MusicRecording",
              name: song.title,
              url: localeUrl(songPath(song), locale),
              inLanguage: locale,
              description,
              image,
              byArtist: { "@type": "MusicGroup", name: song.artist },
              ...(song.illustrator
                ? { contributor: { "@type": "Person", name: song.illustrator } }
                : {}),
              inAlbum: {
                "@type": "MusicAlbum",
                name: song.chapter,
                url: localeUrl(chapterPath(song.chapter), locale),
              },
            },
          ],
        }),
      ],
    };
  },
  notFoundComponent: SongNotFound,
  component: SongPage,
});

function SongNotFound() {
  const t = useT();
  return (
    <>
      <SiteHeader />
      <main className="app-shell">
        <section className="panel">
          <h1 className="panel-title">{t.seo.songNotFound}</h1>
          <p className="meta">
            {t.song.notFoundBody} <Link to="/charts">{t.song.backToList}</Link>
          </p>
        </section>
      </main>
    </>
  );
}

/** Up to `limit` other songs, starting after `song` in catalog order so neighbouring pages link to different ones. */
function related(song: CatalogSong, match: (other: CatalogSong) => boolean, limit = 8) {
  const start = catalogSongs.indexOf(song);
  return [...catalogSongs.slice(start + 1), ...catalogSongs.slice(0, start)]
    .filter(match)
    .slice(0, limit);
}

function SongLinks({ heading, songs }: { heading: string; songs: CatalogSong[] }) {
  if (!songs.length) return null;
  return (
    <section className="panel song-links">
      <div className="panel-head">
        <h2 className="panel-title">{heading}</h2>
      </div>
      <ul>
        {songs.map((other) => (
          <li key={other.id}>
            <Link to="/charts/$id" params={{ id: other.id }}>
              <span className="record-title">{other.title}</span>
              <span className="record-artist">{other.artist}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The player's record on each of this song's charts once a save is loaded, else the way to have one. */
function YourRecords({ song }: { song: CatalogSong }) {
  const { loaded } = useSave();
  const t = useT();
  if (!loaded)
    return (
      <section className="panel records-cta">
        <div>
          <h2 className="panel-title">{t.song.yourRecords}</h2>
          <p className="meta">{t.song.recordsCta}</p>
        </div>
        <Link to="/phigrospp" className="btn">
          {t.ppp.get}
        </Link>
      </section>
    );
  const ranking = calculateRanking(loaded.document);
  const bestIndex = new Map(ranking.best.map((chart, index) => [chart.key, index + 1]));
  const records = ranking.charts.filter((chart) => canonicalSongId(chart.songId) === song.id);
  const columns = [
    t.song.difficulty,
    t.song.constant,
    t.song.score,
    t.song.acc,
    t.song.rank,
    "RKS",
  ];
  return (
    <section className="panel your-records">
      <div className="panel-head">
        <h2 className="panel-title">{t.song.yourRecords}</h2>
      </div>
      <div className="chart-stats-scroll">
        <table className="song-diff-table">
          <thead>
            <tr>
              {columns.map((name) => (
                <th key={name} scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LEVELS.map((level, levelIndex) => {
              if (song.constants[levelIndex] == null) return null;
              const record = records.find((chart) => chart.levelIndex === levelIndex);
              const best = record && bestIndex.get(record.key);
              return (
                <tr key={level}>
                  <td>
                    <Difficulty level={level} />
                  </td>
                  <td className="num">{song.constants[levelIndex]!.toFixed(1)}</td>
                  {record ? (
                    <>
                      <td className="num record-score">{score7(record.score)}</td>
                      <td className="num">{record.accuracy.toFixed(2)}%</td>
                      <td>
                        <Rank score={record.score} fc={record.fc} />
                      </td>
                      <td className="num">
                        {record.rks.toFixed(2)}
                        {best && <span className="meta"> · {t.song.best(best)}</span>}
                      </td>
                    </>
                  ) : (
                    <td className="meta" colSpan={4}>
                      {t.song.notPlayed}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TopPlays({ id, tops }: { id: string; tops: { level: LevelName; plays: Play[] }[] }) {
  const t = useT();
  // a song nobody played yet says so, with the way to be its first
  if (!tops.some(({ plays }) => plays.length))
    return (
      <section className="panel">
        <h2 className="panel-title">{t.tabs.leaderboard}</h2>
        <p className="meta">{t.song.noPlays}</p>
        <PlaysFrom />
      </section>
    );
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">{t.song.topPlays}</h2>
      </div>
      <p className="meta">
        {t.song.fullLeaderboards}{" "}
        {tops.map(({ level }, index) => (
          <span key={level}>
            {index > 0 && " · "}
            <Link to="/charts/$id/plays/$level" params={{ id, level }} className="text-link">
              {level}
            </Link>
          </span>
        ))}
      </p>
      <PlaysFrom />
      <div className="chart-stats-scroll">
        <table className="song-diff-table">
          <PlayHeadings before={[t.song.difficulty]} />
          <tbody>
            {tops.flatMap(({ level, plays }) =>
              plays.map((play) => (
                <tr key={play.id + level}>
                  <td>
                    <Link to="/charts/$id/plays/$level" params={{ id, level }}>
                      <Difficulty level={level} />
                    </Link>
                  </td>
                  <PlayCells play={play} />
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SongPage() {
  const { id } = Route.useParams();
  const song = catalogSong(id)!; // the loader 404s unknown IDs
  const { stats, tops } = Route.useLoaderData();
  const charts = chartsOf(song, stats);
  const { loaded, credential } = useSave();
  const index = catalogSongs.findIndex((entry) => entry.id === song.id);
  const previous = catalogSongs[(index - 1 + catalogSongs.length) % catalogSongs.length]!;
  const next = catalogSongs[(index + 1) % catalogSongs.length]!;
  const sameChapter = related(song, (other) => other.chapter === song.chapter);
  const sameArtist = related(song, (other) => other.artist === song.artist);
  const navigate = useNavigate();
  const t = useT();
  // ← / → step through the catalog like the pager below, unless a field or a modified shortcut wants the key.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const step = { ArrowLeft: previous, ArrowRight: next }[event.key];
      const target = event.target as HTMLElement;
      if (
        !step ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      if (target.closest("input, textarea, select, [contenteditable], dialog[open]")) return;
      event.preventDefault();
      void navigate({ to: "/charts/$id", params: { id: step.id } });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, previous, next]);
  return (
    <>
      <SiteHeader />
      <main className="app-shell">
        <p className="meta breadcrumb">
          <Link to="/charts">{t.tabs.charts}</Link> / <ChapterLink chapter={song.chapter} /> /{" "}
          {song.title}
        </p>
        {/* On wide screens two columns that scroll on their own: the song and its links to other songs on the left,
         * its charts, records and stats on the right. */}
        <div className="song-layout">
          <div className="song-main">
            <section className="panel song-detail">
              <div className="song-detail-media">
                <img
                  src={gameFile(`/covers/${song.id}.avif`)}
                  width={1024}
                  height={540}
                  alt={
                    song.illustrator
                      ? t.seo.coverAltBy(song.title, song.illustrator)
                      : t.seo.coverAlt(song.title)
                  }
                  decoding="async"
                  fetchPriority="high"
                />
              </div>
              <div className="song-detail-body">
                <h1 className="panel-title">{song.title}</h1>
                <p className="meta">
                  <Link to="/charts" search={{ q: song.artist }} className="artist-link">
                    {song.artist}
                  </Link>{" "}
                  · <ChapterLink chapter={song.chapter} className="chapter-link" />
                </p>
                {song.illustrator && (
                  <p className="meta">{t.song.illustratedBy(song.illustrator)}</p>
                )}
                {credential && (
                  <FavouriteStar key={credential.playerId} credential={credential} song={song.id} />
                )}
              </div>
            </section>
            <SongLinks heading={t.song.moreFrom(song.chapter)} songs={sameChapter} />
            <SongLinks heading={t.song.moreBy(song.artist)} songs={sameArtist} />
          </div>
          <div className="song-side">
            <section className="song-scroll" aria-label={t.song.scrollLabel}>
              {loaded && <YourRecords song={song} />}
              <ChartGlance id={song.id} charts={charts} />
              {stats && (
                <section className="panel chart-stats">
                  <div className="panel-head">
                    <h2 className="panel-title">{t.song.chartStats}</h2>
                  </div>
                  <div className="chart-stats-scroll">
                    <table className="song-diff-table">
                      <thead>
                        <tr>
                          <th scope="col">
                            <span className="sr-only">{t.song.metric}</span>
                          </th>
                          {LEVELS.map(
                            (level, levelIndex) =>
                              song.constants[levelIndex] != null && (
                                <th key={level} scope="col">
                                  <Difficulty level={level} />
                                </th>
                              ),
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {STAT_ROWS.map(([key, format, help]) => (
                          <tr key={key} className={GROUP_STARTS.has(key) ? "row-group" : undefined}>
                            <td className="meta">
                              {t.song.stats[key]}
                              {help && (
                                <abbr
                                  className="stat-help"
                                  title={t.song.help[key as keyof Messages["song"]["help"]]}
                                >
                                  ?
                                </abbr>
                              )}
                            </td>
                            {LEVELS.map(
                              (level, levelIndex) =>
                                song.constants[levelIndex] != null && (
                                  <td key={level} className="num">
                                    {stats[levelIndex] ? format(stats[levelIndex]!, t) : "-"}
                                  </td>
                                ),
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
              <TopPlays id={song.id} tops={tops} />
              {!loaded && <YourRecords song={song} />}
            </section>
            {/* Outside the scroll area so it stays put from one song to the next (← and → follow it too). */}
            <nav className="song-pager" aria-label={t.song.adjacent}>
              <Link
                to="/charts/$id"
                params={{ id: previous.id }}
                className="arrow-row import-option song-pager-prev"
              >
                <span className="arrow-chip">
                  <Arrow />
                </span>
                <span>
                  <span className="import-description">{t.song.previous}</span>
                  <strong>{previous.title}</strong>
                </span>
              </Link>
              <Link
                to="/charts/$id"
                params={{ id: next.id }}
                className="arrow-row import-option song-pager-next"
              >
                <span>
                  <span className="import-description">{t.song.next}</span>
                  <strong>{next.title}</strong>
                </span>
                <span className="arrow-chip">
                  <Arrow />
                </span>
              </Link>
            </nav>
          </div>
        </div>
      </main>
    </>
  );
}
