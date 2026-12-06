import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { catalogSong } from "../catalog";
import { BackLink } from "../components/arrow";
import { ChartPlayer } from "../components/chart-player";
import { Page } from "../components/chrome";
import { Modifiers, multiplierLabel } from "../components/modifiers";
import { PlayerTag, PlayStatusLabel, Timing } from "../components/plays";
import { Difficulty, Rank, score7 } from "../components/primitives";
import { FAN_SITES, fanFile, fanSource, texturesOf } from "../fancharts";
import { gameFile } from "../game";
import { useFormat, useT } from "../i18n";
import { judge } from "../judge";
import { useLiveReload } from "../live";
import { activeMods, modChart } from "../modifiers";
import { LEVELS, type LevelName } from "../modules";
import { decodeReplay, type ReplayFrame, type ReplayHeader } from "../pigeon";
import { type Chart, parseChart, type RawChart } from "../player/chart";
import { decodePhc } from "../player/phc";
import { CARDS, getReplayInfo, type ReplayInfo, tagOf } from "../plays";
import { drawFingers, toPlay } from "../replay-play";
import { playLink, replayLink } from "../rooms";
import { headT, pageMeta, SITE } from "../seo";
import { topics } from "../topics";

// what a replay was played on: a chart of the game, or a fan chart with the files the site kept of it
function playedOn(info: ReplayInfo) {
  const { fan } = info;
  if (fan)
    return {
      title: fan.title,
      artist: fan.composer,
      constant: fan.difficulty,
      chart: `/fan/${fan.file}.phc`,
      background: fanFile(fan.file, "cover.jpg"),
      music: fanFile(fan.file, "song.webm"),
    };
  const song = catalogSong(info.song);
  return (
    song && {
      title: song.title,
      artist: song.artist,
      constant: song.constants[LEVELS.indexOf(info.level as LevelName)] ?? 0,
      chart: gameFile(`/chart-data/${encodeURIComponent(info.song)}/${info.chart}.phc`),
      background: gameFile(`/covers/${song.id}.avif`),
      music: gameFile(`/music/${song.id}.webm`),
    }
  );
}

// link previews show who played what (server/cards/)
export const Route = createFileRoute("/replays/$id")({
  loader: async ({ params }) => {
    const info = await getReplayInfo({ data: params.id });
    if (!info) throw notFound();
    return info;
  },
  head: ({ params, loaderData: info, match }) => {
    const { locale } = headT(match);
    const on = info && playedOn(info);
    if (!info || !on) return {};
    const tag = tagOf(info.player);
    // EZ and HD are also difficulties, so text names the modifiers in full
    const modifiers = info.mods
      ? ` · ${activeMods(info.mods)
          .map(([, , name]) => name)
          .join(", ")} ${multiplierLabel(info.mods)}`
      : "";
    return {
      meta: pageMeta({
        title: `${tag} · ${on.title} (${info.level})`,
        description: `${on.artist} · ${info.level} ${on.constant.toFixed(1)} · ${score7(info.total)} · ${info.accuracy.toFixed(2)}%${modifiers}`,
        path: `/replays/${params.id}`,
        locale,
        themeColor: info.themeColor,
        image: {
          url: `${SITE}/og/replay/${params.id}.jpg`,
          ...CARDS.replay,
          alt: `${tag}, ${on.title} (${info.level}), ${score7(info.total)}`,
        },
        noindex: true,
      }),
    };
  },
  component: ReplayPage,
});

function ReplayPage() {
  const { id } = Route.useParams();
  const info = Route.useLoaderData();
  const t = useT();
  const format = useFormat();
  const [replay, setReplay] = useState<{ header: ReplayHeader; frames: ReplayFrame[] }>();
  const [chart, setChart] = useState<{
    raw: RawChart;
    parsed: Chart;
    textures?: Record<string, string>;
  }>();
  const { fan } = info;
  const on = playedOn(info);
  const file = on?.chart;
  const hash = fan?.file;
  const [error, setError] = useState<string>();
  // its status shows up once the worker judged it
  useLiveReload([info.status === "pending" && topics.player(info.player.id)]);

  useEffect(() => {
    setReplay(undefined);
    setChart(undefined);
    setError(undefined);
    const bytes = (url: string) =>
      fetch(url).then((res) =>
        res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`)),
      );
    if (!file) return;
    Promise.all([bytes(`/api/replays/${encodeURIComponent(id)}`), bytes(file)])
      .then(([sent, data]) => {
        const replay = decodeReplay(new Uint8Array(sent), true);
        const { mods, seed, mirror } = replay.header;
        // the chart as it was played, for the judge and the picture alike
        const raw = modChart(decodePhc(new Uint8Array(data)), mods, seed, mirror === 1);
        setReplay(replay);
        setChart({
          raw,
          parsed: parseChart(raw),
          textures:
            hash === undefined
              ? undefined
              : Object.fromEntries(
                  texturesOf(raw).map((name, place) => [name, fanFile(hash, `tex-${place}.png`)]),
                ),
        });
      })
      .catch((reason: Error) => setError(t.player.loadError(reason.message)));
  }, [id, file, hash, t]);

  const level = info.level;
  const overlay = useMemo(() => replay && drawFingers(replay.header, replay.frames), [replay]);
  // the replay judged like the game did, so the chart is drawn as it was played
  const play = useMemo(
    () =>
      replay &&
      chart &&
      toPlay(
        chart.raw,
        chart.parsed,
        judge(chart.raw, replay.frames, replay.header),
        replay.header,
      ),
    [replay, chart],
  );

  return (
    <Page>
      {on && (
        <div className="player-head">
          {fan ? (
            <BackLink
              to="/leaderboard/fan/$id"
              params={{ id: fan.board }}
              aria-label={t.tabs.leaderboard}
            ></BackLink>
          ) : (
            <BackLink
              to="/charts/$id/plays/$level"
              params={{ id: info.song, level }}
              aria-label={t.tabs.leaderboard}
            ></BackLink>
          )}
          <div className="player-heading">
            <h1>
              {fan ? (
                <span className="song-link">{on.title}</span>
              ) : (
                <Link to="/charts/$id" params={{ id: info.song }} className="song-link">
                  {on.title}
                </Link>
              )}
            </h1>
            <p className="meta">
              <Difficulty level={level} /> {on.constant.toFixed(1)} · {format.date(info.date)}
              {fan && (
                <>
                  {" · "}
                  {t.player.chartedBy(fan.charter)}
                  {" · "}
                  <a href={fanSource(fan)} className="text-link" rel="noreferrer" target="_blank">
                    {t.leaderboard.fanOn(FAN_SITES[fan.site])}
                  </a>
                </>
              )}
            </p>
            <p className="meta player-by">
              <PlayerTag player={info.player} />
              <PlayStatusLabel status={info.status} />
              {t.song.playedWith(info.phigrospp)}
              <a href={replayLink(id)} className="link-button">
                {t.song.watchInGame}
              </a>
              {replay && !fan && (
                <a
                  href={playLink(info.song, level, info.mods, replay.header.seed)}
                  className="link-button"
                >
                  {t.song.playInGame}
                </a>
              )}
            </p>
          </div>
          <p className="replay-result">
            <span title={info.mods ? score7(info.score) : undefined}>{score7(info.total)}</span>
            {info.mods > 0 && (
              <span className="meta">
                {multiplierLabel(info.mods)}
                <Modifiers mods={info.mods} />
              </span>
            )}
            <span className="meta">{info.accuracy.toFixed(2)}%</span>
            {info.timing !== null && (
              <span className="meta">
                {t.song.timing} <Timing timing={info.timing} />
              </span>
            )}
            <Rank score={info.score} fc={info.fc} />
          </p>
        </div>
      )}
      {error && <p className="meta">{error}</p>}
      {fan?.kept === false ? (
        <p className="meta">{t.player.noSong(FAN_SITES[fan.site])}</p>
      ) : chart && on ? (
        <ChartPlayer
          key={id}
          chart={chart.parsed}
          background={on.background}
          music={on.music}
          title={on.title}
          level={`${level}  Lv.${Math.floor(on.constant)}`}
          textures={chart.textures}
          overlay={overlay}
          play={play}
        />
      ) : (
        !error && <p className="meta">{t.player.loading}</p>
      )}
    </Page>
  );
}
