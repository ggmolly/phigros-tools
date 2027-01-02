import { Link, linkOptions } from "@tanstack/react-router";
import {
  Breadcrumb,
  BreadcrumbPage,
  cx,
  HeaderTitle,
  LongTable,
  TableHeader,
  Tooltip,
} from "judgeline";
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
import { ToBreadcrumb, ToButton, ToText } from "./links";
import { Difficulty, EMPTY, levelPlate, Note, Scroll, Section } from "./primitives";
import { chapterTarget, QUIET_LINK, SongChapter } from "./song-table";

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
      <Section level={1} title={t.seo.songNotFound}>
        <p className="text-dim">
          {t.song.notFoundBody} <ToText to="/charts">{t.song.backToList}</ToText>
        </p>
      </Section>
    </Page>
  );
}

/** Where a page of /charts is: under the list, and its `chapter` for a song's. */
export function ChartsBreadcrumb({ chapter, title }: { chapter?: string; title: string }) {
  const t = useT();
  return (
    <Breadcrumb aria-label={t.tabs.charts} className="mb-2 text-base">
      <ToBreadcrumb to="/charts">{t.tabs.charts}</ToBreadcrumb>
      {chapter && <ToBreadcrumb {...chapterTarget(chapter)}>{chapter}</ToBreadcrumb>}
      <BreadcrumbPage>{title}</BreadcrumbPage>
    </Breadcrumb>
  );
}

const COLUMN =
  "scroll-thin flex min-w-0 flex-col gap-4.5 columns:min-h-0 columns:overflow-y-auto columns:overscroll-contain";

/** A song's page: the song on one side, its charts on the other, `end` staying in sight under them. */
export function SongColumns({
  song,
  children,
  end,
}: {
  song: ReactNode;
  children: ReactNode;
  end: ReactNode;
}) {
  const t = useT();
  return (
    <div className="grid grid-cols-1 gap-4.5 columns:h-[calc(100svh-var(--topbar)-5.25rem)] columns:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div data-column className={COLUMN}>
        {song}
      </div>
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <section data-column className={cx(COLUMN, "flex-1")} aria-label={t.song.scrollLabel}>
          {children}
        </section>
        {end}
      </div>
    </div>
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
    <Section className="grid shrink-0 items-start gap-x-6 gap-y-4 px-4 py-4 sm:px-7 sm:py-5 md:max-lg:grid-cols-2">
      <img
        className="w-full animate-uncover"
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
      <div className="grid min-w-0 justify-items-start gap-2">
        <HeaderTitle level={1} className="text-3xl leading-tight">
          {song.title}
        </HeaderTitle>
        <p className="text-dim">
          <Link to="/charts" search={{ q: song.artist }} className={QUIET_LINK}>
            {song.artist}
          </Link>{" "}
          · <SongChapter song={song} className={cx(QUIET_LINK, "underline")} />
        </p>
        {song.illustrator && <Note>{t.song.illustratedBy(song.illustrator)}</Note>}
        {children}
      </div>
    </Section>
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

/** A chart's player. */
export const playerTarget = (song: CatalogSong | CustomSong, level: string, at?: number) =>
  isCustom(song)
    ? linkOptions({
        to: "/charts/custom/$chapter/$song/play/$level",
        params: { ...customParams(song), level },
        search: { t: at },
      })
    : linkOptions({
        to: "/charts/$id/play/$level",
        params: { id: song.id, level: level as LevelName },
        search: { t: at },
      });

const CARD_LINK = "text-dim underline underline-offset-3 hover:text-glow pointer-coarse:py-2.5";
const CARD_BUTTON = "min-h-9 flex-1 px-3 text-sm pointer-coarse:min-h-11";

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
    <section
      className="grid shrink-0 grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3 sm:gap-4.5"
      aria-label={t.tabs.charts}
    >
      {charts.map(({ level, constant, charter, stats }) => {
        const trait = stats && character(stats);
        const curve = curves?.[level];
        return (
          <Section
            key={level}
            className={cx(
              "flex flex-col gap-1 border-(--plate) border-t-3 bg-black/45 px-4 py-4 text-white!",
              levelPlate(level),
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <Difficulty level={level} />
              {!custom && (
                <GameLink href={playLink(song.id, level)} className={cx(CARD_LINK, "text-sm")}>
                  {t.song.playInGame}
                </GameLink>
              )}
            </div>
            <span className="font-bold text-4xl">{constant}</span>
            <Note>{custom ? t.song.chartLevel : t.song.chartConstant}</Note>
            {trait && (
              <span className="mt-2 font-semibold">
                {trait.type === "mixed" ? t.song.mixed : t.song.heavy[trait.type](trait.percent)}
              </span>
            )}
            {charter && <span className="wrap-anywhere">{charter}</span>}
            {stats && (
              <Note>
                {t.song.notesLine(
                  format.number(stats.notes),
                  format.number(stats.avgNps, { maximumFractionDigits: 1 }),
                )}
              </Note>
            )}
            {curve && (
              <Link
                // a second before it, 0 being the start
                {...playerTarget(song, level, Math.max(0, Math.floor(curve.peak) - 1) || undefined)}
                className="group mt-2 block"
              >
                <svg
                  viewBox={`0 0 ${curve.bars.length * 10} 100`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="h-9 w-full fill-white/28"
                >
                  <path d={barsPath(curve.bars)} />
                  <path d={barsPath(curve.bars.map(Math.floor))} className="fill-white" />
                </svg>
                <span className="text-dim text-sm underline underline-offset-3 group-hover:text-glow">
                  {t.song.hardestAt(mmss(curve.peak))}
                </span>
              </Link>
            )}
            <div className="mt-auto flex flex-wrap gap-1.5 px-1 pt-3">
              <ToButton {...playerTarget(song, level)} look="glass" className={CARD_BUTTON}>
                {t.song.preview}
              </ToButton>
              {!custom && (
                <ToButton
                  to="/charts/$id/plays/$level"
                  params={{ id: song.id, level: level as LevelName }}
                  look="glass"
                  className={CARD_BUTTON}
                >
                  {t.tabs.leaderboard}
                </ToButton>
              )}
            </div>
          </Section>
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
    <Section title={t.song.chartStats} className="shrink-0">
      <Scroll aria-label={t.song.chartStats}>
        <LongTable className="whitespace-nowrap min-w-max max-sm:[&_:is(td,th)]:px-2.5">
          <thead>
            <tr>
              <TableHeader>
                <span className="sr-only">{t.song.metric}</span>
              </TableHeader>
              {charts.map(({ level }) => (
                <TableHeader key={level}>
                  <Difficulty level={level} />
                </TableHeader>
              ))}
            </tr>
          </thead>
          <tbody>
            {STAT_ROWS.map(([key, format, help]) => (
              <tr
                key={key}
                className={
                  GROUP_STARTS.has(key) ? "*:[td]:border-white/40 *:[td]:border-t" : undefined
                }
              >
                <td className="text-dim">
                  {t.song.stats[key]}
                  {help && (
                    <Tooltip text={t.song.help[key as keyof Messages["song"]["help"]]}>
                      <button
                        type="button"
                        className="ms-2 size-4.5 cursor-help rounded-full bg-white/15 text-xs hover:text-white"
                      >
                        ?
                      </button>
                    </Tooltip>
                  )}
                </td>
                {charts.map(({ level, stats }) => (
                  <td key={level}>{stats ? format(stats, t) : EMPTY}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </LongTable>
      </Scroll>
    </Section>
  );
}
