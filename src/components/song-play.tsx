import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import * as v from "valibot";
import {
  type CatalogSong,
  type CustomSong,
  customParams,
  isCustom,
  songCard,
  songCover,
  songKey,
  songPath,
} from "../catalog";
import { bpmRange, type ChartStats } from "../chartStats";
import { decodePhc } from "../coo";
import { type Files, filesAt } from "../fancharts";
import { chartDataFile, fetchBytes, gameFile } from "../game";
import { useT } from "../i18n";
import type { Locale } from "../i18n/locales";
import type { Messages } from "../i18n/messages";
import { freeChart, type Chart as PlayerChart, parseChart } from "../player/chart";
import { pageHead, pageMeta, SITE } from "../seo";
import { BackLink } from "./arrow";
import { type Chart, chartsOf } from "./chart-overview";
import { ChartPlayer } from "./chart-player";
import { Page } from "./chrome";
import { SongLink } from "./song-table";

type Song = CatalogSong | CustomSong;

export const PlaySearch = v.object({
  t: v.fallback(
    v.optional(
      v.pipe(v.unknown(), v.transform(Number), v.finite(), v.minValue(1), v.transform(Math.floor)),
    ),
    undefined,
  ),
});

// a chart of a song's, `level` one it has, or undefined
export const chartOf = (
  song: Song | undefined,
  level: string,
  stats: (ChartStats | null)[] | null,
) => song && chartsOf(song, stats).find((chart) => chart.level === level);

// where a chart plays
const playPath = (song: Song, level: string) => `${songPath(song)}/play/${level}`;

// the head of a chart's player, `details` from getSongDetails and `time` the second it starts at
export function playHead(
  song: Song | undefined,
  level: string,
  details: { stats: (ChartStats | null)[] | null; themeColor?: string } | undefined,
  time: number | undefined,
  locale: Locale,
  t: Messages,
) {
  const chart = chartOf(song, level, details?.stats ?? null);
  if (!song || !chart)
    return {
      meta: pageMeta({
        title: t.seo.playFallbackTitle,
        description: t.seo.playFallbackDescription,
        path: song ? playPath(song, level) : "/charts",
        locale,
        noindex: true,
      }),
    };
  const stats = chart.stats;
  const at = time
    ? t.seo.playAt(`${Math.floor(time / 60)}:${String(time % 60).padStart(2, "0")}`)
    : "";
  const statsLine = stats && t.seo.playStats(stats.notes.toLocaleString(locale), bpmRange(stats));
  return pageHead({
    title: `${t.seo.playTitle(song.title, level)}${at}`,
    description: [t.seo.playDescription(level, song.title, song.artist, at), statsLine]
      .filter(Boolean)
      .join(" "),
    path: playPath(song, level),
    locale,
    themeColor: details?.themeColor,
    image: {
      url: `${SITE}${songCard(song, level)}${time ? `?t=${time}` : ""}`,
      width: 1200,
      height: 630,
      alt: [`${song.title} (${level} ${chart.constant}) · ${song.artist}`, statsLine]
        .filter(Boolean)
        .join(" · "),
    },
    noindex: true,
  });
}

// a custom chart's files are next to it, as the chart names them: its GIFs show their first frame only, as the site
// lays out the frames of the fan charts' alone
async function loadChart(song: Song, level: string) {
  if (!isCustom(song))
    return { chart: parseChart(decodePhc(await fetchBytes(chartDataFile(song.id, level)))) };
  const raw = decodePhc(await fetchBytes(`${song.folder}${level}.phc`));
  const files = filesAt(raw, (kind, name) =>
    kind === "gifs" ? undefined : song.folder + name.split("/").map(encodeURIComponent).join("/"),
  );
  return { chart: parseChart(raw), files };
}

export function SongPlay({
  song,
  level,
  startAt,
}: {
  song: Song;
  level: string;
  startAt?: number;
}) {
  const t = useT();
  const [loaded, setLoaded] = useState<{ chart: PlayerChart; files?: Files }>();
  const [error, setError] = useState<string>();
  // raised by the retry button, to load the chart again
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt only asks for another load
  useEffect(() => {
    let live = true;
    setLoaded(undefined);
    setError(undefined);
    loadChart(song, level)
      .then((result) => live && setLoaded(result))
      .catch((reason: Error) => live && setError(t.player.loadError(reason.message)));
    return () => {
      live = false;
    };
  }, [song, level, t, attempt]);

  // the chart another level replaced is freed once that one is drawn
  const drawn = useRef(loaded?.chart);
  useEffect(() => {
    if (drawn.current && drawn.current !== loaded?.chart) freeChart(drawn.current);
    drawn.current = loaded?.chart;
  }, [loaded]);

  const charts = chartsOf(song, null);
  const chart = charts.find((other) => other.level === level)!; // the route 404s levels the song lacks
  const charter = chart.charter?.trim();
  return (
    <Page>
      <div className="player-head">
        {isCustom(song) ? (
          <BackLink
            to="/charts/custom/$chapter/$song"
            params={customParams(song)}
            aria-label={t.player.back}
          />
        ) : (
          <BackLink to="/charts/$id" params={{ id: song.id }} aria-label={t.player.back} />
        )}
        <div className="player-heading">
          <h1>
            <SongLink song={song} className="song-link">
              {song.title}
            </SongLink>
          </h1>
          <p className="meta">
            {song.artist}
            {charter && ` · ${t.player.chartedBy(charter)}`}
          </p>
        </div>
        <nav className="seg player-levels" aria-label={t.common.difficulty}>
          {charts.map((other) => (
            <LevelLink
              key={other.level}
              song={song}
              chart={other}
              current={other.level === level}
            />
          ))}
        </nav>
      </div>
      {loaded ? (
        <ChartPlayer
          key={songKey(song)}
          chart={loaded.chart}
          files={loaded.files}
          background={songCover(song, "full")}
          music={isCustom(song) ? `${song.folder}music.webm` : gameFile(`/music/${song.id}.webm`)}
          title={song.title}
          level={`${level}  Lv.${chart.badge}`}
          startAt={startAt}
          chartKey={
            isCustom(song)
              ? `custom/${song.code}/${customParams(song).song}.${level}`
              : `${song.id}.${level}`
          }
        />
      ) : (
        <div className="chart-player">
          <div className="chart-player-stage" role="status">
            <p className="meta">{error ?? t.player.loading}</p>
            {error && (
              <button type="button" className="btn" onClick={() => setAttempt(attempt + 1)}>
                {t.common.retry}
              </button>
            )}
          </div>
        </div>
      )}
    </Page>
  );
}

function LevelLink({ song, chart, current }: { song: Song; chart: Chart; current: boolean }) {
  const props = {
    className: `num seg-option level-${chart.level.toLowerCase()}`,
    "aria-current": current ? ("page" as const) : undefined,
    children: (
      <>
        <small>{chart.level}</small>
        {chart.constant}
      </>
    ),
  };
  return isCustom(song) ? (
    <Link
      to="/charts/custom/$chapter/$song/play/$level"
      params={{ ...customParams(song), level: chart.level }}
      {...props}
    />
  ) : (
    <Link
      to="/charts/$id/play/$level"
      params={{ id: song.id, level: chart.level as never }}
      {...props}
    />
  );
}
