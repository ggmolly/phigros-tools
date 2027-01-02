import { Tabs } from "judgeline";
import { useEffect, useRef, useState } from "react";
import {
  type CatalogSong,
  type CustomSong,
  chartFile,
  customParams,
  isCustom,
  songCard,
  songCover,
  songKey,
  songPath,
} from "../catalog";
import { bpmRange, type ChartStats } from "../chartStats";
import { decodePhc, strainsOf } from "../coo";
import { type Files, filesAt } from "../fancharts";
import { fetchBytes, gameFile } from "../game";
import { useT } from "../i18n";
import type { Locale } from "../i18n/locales";
import type { Messages } from "../i18n/messages";
import { freeChart, type Chart as PlayerChart, parseChart } from "../player/chart";
import { loadArt } from "../player/render";
import { pageHead, pageMeta, SITE } from "../seo";
import { chartsOf, playerTarget } from "./chart-overview";
import { ChartPlayer, PlayerHead, PlayerWaiting } from "./chart-player";
import { Page } from "./chrome";
import { ToBack, ToTab } from "./links";
import { PICKED } from "./primitives";
import { SongLink, songTarget } from "./song-table";

type Song = CatalogSong | CustomSong;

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
  const [phc] = await Promise.all([fetchBytes(chartFile(song, level)), loadArt()]);
  const raw = decodePhc(phc);
  const strains = strainsOf(phc);
  if (!isCustom(song)) return { chart: parseChart(raw), strains };
  const files = filesAt(raw, (kind, name) =>
    kind === "gifs" ? undefined : song.folder + name.split("/").map(encodeURIComponent).join("/"),
  );
  return { chart: parseChart(raw), strains, files };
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
  const [loaded, setLoaded] = useState<{
    chart: PlayerChart;
    strains: Float64Array;
    files?: Files;
  }>();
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
      <PlayerHead
        back={<ToBack {...songTarget(song)} aria-label={t.player.back} />}
        title={
          <SongLink song={song} className="hover:text-glow">
            {song.title}
          </SongLink>
        }
        end={
          <Tabs aria-label={t.common.difficulty} className="mx-1 max-sm:w-full">
            {charts.map((other) => (
              <ToTab
                key={other.level}
                {...playerTarget(song, other.level)}
                className={`grid-flow-col place-content-center gap-2 text-base max-sm:flex-1 max-sm:px-0 ${PICKED[other.level]}`}
                current={other.level === level}
              >
                <small className="text-xs">{other.level}</small>
                {other.constant}
              </ToTab>
            ))}
          </Tabs>
        }
      >
        <p className="text-dim">
          {song.artist}
          {charter && ` · ${t.player.chartedBy(charter)}`}
        </p>
      </PlayerHead>
      {loaded ? (
        <ChartPlayer
          key={songKey(song)}
          chart={loaded.chart}
          strains={loaded.strains}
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
        <PlayerWaiting error={error} retry={() => setAttempt(attempt + 1)} />
      )}
    </Page>
  );
}
