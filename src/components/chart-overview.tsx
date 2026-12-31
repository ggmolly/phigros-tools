import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  type CatalogSong,
  CUSTOM_LEVELS,
  type CustomSong,
  chapterPath,
  customLevels,
  customParams,
  isCustom,
  songCard,
  songCover,
  songPath,
} from "../catalog";
import { bpmRange, type ChartStats, type Curve } from "../chartStats";
import { useFormat, useT } from "../i18n";
import type { Locale } from "../i18n/locales";
import { type Messages, messagesOf } from "../i18n/messages";
import { LEVELS, type LevelName } from "../modules";
import { barsPath } from "../player/strain";
import { playLink } from "../rooms";
import {
  breadcrumbs,
  englishOnlyMeta,
  joinSentences,
  jsonLd,
  localeUrl,
  pageLinks,
  pageMeta,
  SITE,
  SITE_NAME,
} from "../seo";
import { Page } from "./chrome";
import { GameLink } from "./game-link";
import { Difficulty, EMPTY } from "./primitives";
import { ChapterLink, SongChapter } from "./song-table";

// the head of a song's page, `details` from getSongDetails
export function songHead(
  song: CatalogSong | CustomSong | undefined,
  details: { stats: (ChartStats | null)[] | null; themeColor?: string } | undefined,
  locale: Locale,
  t: Messages,
) {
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
  const path = songPath(song);
  const charts = chartsOf(song, details?.stats ?? null);
  const image = `${SITE}${songCard(song, charts.at(-1)!.level)}`;
  const description = songSentences(song, charts, locale);
  return {
    meta: [
      ...pageMeta({
        title: `${song.title} — ${song.artist}`,
        description,
        path,
        locale,
        type: "music.song",
        themeColor: details?.themeColor,
        image: {
          url: image,
          width: 1200,
          height: 630,
          alt: song.illustrator
            ? t.seo.coverAltBy(song.title, song.illustrator)
            : t.seo.coverAlt(song.title),
        },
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
              [song.title, path],
            ],
            locale,
          ),
          {
            "@type": "MusicRecording",
            name: song.title,
            url: localeUrl(path, locale),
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
}

export function SongNotFound() {
  const t = useT();
  return (
    <Page>
      <section className="panel">
        <h1 className="panel-title">{t.seo.songNotFound}</h1>
        <p className="meta">
          {t.song.notFoundBody} <Link to="/charts">{t.song.backToList}</Link>
        </p>
      </section>
    </Page>
  );
}

export function SongBreadcrumb({ song }: { song: CatalogSong | CustomSong }) {
  const t = useT();
  return (
    <p className="meta breadcrumb">
      <Link to="/charts">{t.tabs.charts}</Link> / <ChapterLink chapter={song.chapter} /> /{" "}
      {song.title}
    </p>
  );
}

// the cover and credits of a song's page, `children` under them
export function SongHero({
  song,
  children,
}: {
  song: CatalogSong | CustomSong;
  children?: ReactNode;
}) {
  const t = useT();
  return (
    <section className="panel song-detail">
      <div className="song-detail-media">
        <img
          src={songCover(song, "full")}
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
          · <SongChapter song={song} className="chapter-link" />
        </p>
        {song.illustrator && <p className="meta">{t.song.illustratedBy(song.illustrator)}</p>}
        {children}
      </div>
    </section>
  );
}

export function mmss(totalSeconds: number) {
  const seconds = Math.round(totalSeconds);
  const ss = String(seconds % 60).padStart(2, "0");
  if (seconds < 3600) return `${Math.floor(seconds / 60)}:${ss}`;
  return `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${ss}`;
}

export const TYPES = ["tap", "drag", "hold", "flick"] as const;
// taps are the bulk of most charts, so a chart stands out by its share of other types
// (thresholds tuned on the catalog)
const STANDS_OUT = { drag: 0.35, hold: 0.3, flick: 0.15 };

function character(stats: ChartStats) {
  const share = (type: (typeof TYPES)[number]) => stats[type] / stats.notes;
  const standing = (["drag", "hold", "flick"] as const)
    .filter((type) => share(type) >= STANDS_OUT[type])
    .sort((a, b) => share(b) / STANDS_OUT[b] - share(a) / STANDS_OUT[a]);
  const main: (typeof TYPES)[number] | "mixed" = standing.length
    ? standing[0]!
    : share("tap") >= 0.75
      ? "tap"
      : "mixed";
  return { type: main, percent: main === "mixed" ? 0 : Math.round(share(main) * 100) };
}

export type Chart = {
  level: string;
  // the constant, or a custom chapter's level ("?" for SP)
  constant: string;
  // the level's whole number, as the game shows it
  badge: string;
  charter: string | null;
  stats: ChartStats | null;
};

// stats by LEVELS, or by CUSTOM_LEVELS for a custom song
export function chartsOf(
  song: CatalogSong | CustomSong,
  stats: (ChartStats | null)[] | null,
): Chart[] {
  if (isCustom(song))
    return customLevels(song).map((level) => {
      const index = CUSTOM_LEVELS.indexOf(level as (typeof CUSTOM_LEVELS)[number]);
      const constant = String(song.constants[index] ?? "?");
      return {
        level,
        constant,
        badge: constant,
        charter: (index < LEVELS.length ? song.charters[index] : song.sp) ?? null,
        stats: stats?.[index] ?? null,
      };
    });
  return LEVELS.flatMap((level, index) => {
    const constant = song.constants[index];
    return constant == null
      ? []
      : [
          {
            level,
            constant: constant.toFixed(1),
            badge: String(Math.floor(constant)),
            charter: song.charters[index] ?? null,
            stats: stats?.[index] ?? null,
          },
        ];
  });
}

const list = (items: string[], locale: Locale) =>
  new Intl.ListFormat(locale, { type: "conjunction" }).format(items);

// the description of a song's page for search engines and link previews
export function songSentences(song: CatalogSong | CustomSong, charts: Chart[], locale: Locale) {
  const t = messagesOf(locale).seo;
  const byCharter = new Map<string, string[]>();
  for (const { level, charter } of charts) {
    const name = charter?.trim();
    if (name) byCharter.set(name, [...(byCharter.get(name) ?? []), level]);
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
  const hardest = charts.at(-1);
  const stats = hardest?.stats;
  const chartList = list(
    charts.map(({ level, constant }) => `${level} ${constant}`),
    locale,
  );
  return joinSentences(
    [
      t.songIntro(song.title, song.artist, song.chapter),
      charts.length === 1
        ? t.oneChart(chartList, charters)
        : t.nCharts(charts.length, chartList, charters),
      stats &&
        t.hardest(
          hardest.level,
          stats.notes.toLocaleString(locale),
          mmss(stats.lengthSec),
          bpmRange(stats),
        ),
      song.illustrator && t.coverBy(song.illustrator),
    ],
    locale,
  );
}

// to a chart's player
export function PlayLink({
  song,
  level,
  ...props
}: {
  song: CatalogSong | CustomSong;
  level: string;
  search?: { t?: number };
  className: string;
  "aria-current"?: "page";
  children: ReactNode;
}) {
  return isCustom(song) ? (
    <Link
      to="/charts/custom/$chapter/$song/play/$level"
      params={{ ...customParams(song), level }}
      {...props}
    />
  ) : (
    <Link
      to="/charts/$id/play/$level"
      params={{ id: song.id, level: level as LevelName }}
      {...props}
    />
  );
}

// a custom song is only previewed: the game's links play its own songs, and only those have leaderboards
export function ChartGlance({
  song,
  charts,
  curves,
}: {
  song: CatalogSong | CustomSong;
  charts: Chart[];
  curves: Record<string, Curve> | null;
}) {
  const t = useT();
  const format = useFormat();
  const custom = isCustom(song);
  return (
    <section className="chart-glance" aria-label={t.tabs.charts}>
      {charts.map(({ level, constant, charter, stats }) => {
        const trait = stats && character(stats);
        const curve = curves?.[level];
        return (
          <div key={level} className={`panel glance-card level-${level.toLowerCase()}`}>
            <span className="glance-head">
              <Difficulty level={level} />
              {!custom && (
                <GameLink href={playLink(song.id, level)} className="link-button">
                  {t.song.playInGame}
                </GameLink>
              )}
            </span>
            <span className="glance-constant">{constant}</span>
            <span className="meta">{custom ? t.song.chartLevel : t.song.chartConstant}</span>
            {trait && (
              <strong>
                {trait.type === "mixed" ? t.song.mixed : t.song.heavy[trait.type](trait.percent)}
              </strong>
            )}
            {charter && <span>{charter}</span>}
            {stats && (
              <span className="meta">
                {t.song.notesLine(
                  format.number(stats.notes),
                  format.number(stats.avgNps, { maximumFractionDigits: 1 }),
                )}
              </span>
            )}
            {curve && (
              <PlayLink
                song={song}
                level={level}
                // a second before it, 0 being the start
                search={{ t: Math.max(0, Math.floor(curve.peak) - 1) || undefined }}
                className="glance-curve"
              >
                <svg
                  viewBox={`0 0 ${curve.bars.length * 10} 100`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path d={barsPath(curve.bars)} />
                  <path d={barsPath(curve.bars.map(Math.floor))} />
                </svg>
                <span className="link-button">{t.song.hardestAt(mmss(curve.peak))}</span>
              </PlayLink>
            )}
            <span className="chart-links">
              <PlayLink song={song} level={level} className="link-button">
                {t.song.preview}
              </PlayLink>
              {!custom && (
                <Link
                  to="/charts/$id/plays/$level"
                  params={{ id: song.id, level: level as LevelName }}
                  className="link-button"
                >
                  {t.tabs.leaderboard}
                </Link>
              )}
            </span>
          </div>
        );
      })}
    </section>
  );
}

// every field comes from the chart files (scripts/chart-stats.ts)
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
  ["bpm", bpmRange],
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
const GROUP_STARTS = new Set(["length", "chords", "notesPerLine"]);

export function ChartStatsPanel({ charts }: { charts: Chart[] }) {
  const t = useT();
  if (!charts.some((chart) => chart.stats)) return null;
  return (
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
              {charts.map(({ level }) => (
                <th key={level} scope="col">
                  <Difficulty level={level} />
                </th>
              ))}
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
                {charts.map(({ level, stats }) => (
                  <td key={level} className="num">
                    {stats ? format(stats, t) : EMPTY}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
