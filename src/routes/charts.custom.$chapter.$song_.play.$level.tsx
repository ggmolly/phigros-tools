import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { customLevels, customParams, customSong } from "../catalog";
import { BackLink } from "../components/arrow";
import { ChartPlayer } from "../components/chart-player";
import { Page } from "../components/chrome";
import { texturesOf } from "../fancharts";
import { fetchBytes } from "../game";
import { useT } from "../i18n";
import { LEVELS, type LevelName } from "../modules";
import { type Chart, parseChart } from "../player/chart";
import { decodePhc } from "../player/phc";
import { headT, pageMeta } from "../seo";

// a custom chapter song's chart in the site's player
export const Route = createFileRoute("/charts/custom/$chapter/$song_/play/$level")({
  loader: ({ params }) => {
    const song = customSong(params.chapter, params.song);
    if (!song || !customLevels(song).includes(params.level)) throw notFound();
    return song;
  },
  head: ({ params, loaderData, match }) => {
    const { locale, t } = headT(match);
    return {
      meta: pageMeta({
        title: loaderData
          ? t.seo.playTitle(loaderData.title, params.level)
          : t.seo.playFallbackTitle,
        description: loaderData
          ? t.seo.playDescription(params.level, loaderData.title, loaderData.artist, "")
          : t.seo.playFallbackDescription,
        path: `/charts/custom/${params.chapter}/${encodeURIComponent(params.song)}/play/${params.level}`,
        locale,
        noindex: true,
      }),
    };
  },
  component: CustomSongPage,
});

function CustomSongPage() {
  const song = Route.useLoaderData();
  const { level } = Route.useParams();
  const t = useT();
  const [chart, setChart] = useState<{ chart: Chart; textures: Record<string, string> }>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let live = true;
    setChart(undefined);
    setError(undefined);
    fetchBytes(`${song.folder}${level}.phc`)
      .then((data) => {
        if (!live) return;
        const raw = decodePhc(data);
        const textures = texturesOf(raw).map((name) => [
          name,
          song.folder + name.split("/").map(encodeURIComponent).join("/"),
        ]);
        setChart({ chart: parseChart(raw), textures: Object.fromEntries(textures) });
      })
      .catch((reason: Error) => live && setError(t.player.loadError(reason.message)));
    return () => {
      live = false;
    };
  }, [song.folder, level, t]);

  const index = LEVELS.indexOf(level as LevelName);
  const charter = index < 0 ? song.sp : song.charters[index];
  return (
    <Page>
      <div className="player-head">
        <BackLink
          to="/charts/custom/$chapter/$song"
          params={customParams(song)}
          aria-label={t.player.back}
        />
        <div className="player-heading">
          <h1>
            <Link
              to="/charts/custom/$chapter/$song"
              params={customParams(song)}
              className="song-link"
            >
              {song.title}
            </Link>
          </h1>
          <p className="meta">
            {song.artist}
            {charter && ` · ${t.player.chartedBy(charter)}`}
          </p>
        </div>
        <nav className="seg player-levels" aria-label={t.common.difficulty}>
          {customLevels(song).map((name) => (
            <Link
              key={name}
              to="/charts/custom/$chapter/$song/play/$level"
              params={{ ...customParams(song), level: name }}
              className={`num seg-option level-${name.toLowerCase()}`}
              aria-current={name === level ? "page" : undefined}
            >
              <small>{name}</small>
              {song.constants[LEVELS.indexOf(name as LevelName)] ?? "?"}
            </Link>
          ))}
        </nav>
      </div>
      {chart ? (
        <ChartPlayer
          key={song.folder}
          chart={chart.chart}
          textures={chart.textures}
          background={`${song.folder}cover.jpg`}
          music={`${song.folder}music.webm`}
          title={song.title}
          level={`${level}  Lv.${song.constants[index] ?? "?"}`}
          chartKey={`custom/${song.code}/${customParams(song).song}.${level}`}
        />
      ) : (
        <div className="chart-player">
          <div className="chart-player-stage" role="status">
            <p className="meta">{error ?? t.player.loading}</p>
          </div>
        </div>
      )}
    </Page>
  );
}
