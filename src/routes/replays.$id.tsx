import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { DocumentLink } from "judgeline";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { catalogSong } from "../catalog";
import { ChartPlayer, PlayerHead, PlayerWaiting, type Watch } from "../components/chart-player";
import { Page } from "../components/chrome";
import { GameLink } from "../components/game-link";
import { ToBack } from "../components/links";
import { Modifiers, multiplierLabel } from "../components/modifiers";
import { PlayerTag, PlayStatusLabel, Timing } from "../components/plays";
import { Difficulty, Note, Rank, score7 } from "../components/primitives";
import { ReplayStats } from "../components/replay-stats";
import { activeMods, type Judged, judge, modChart, type RawChart, strainsOf } from "../coo";
import {
  FAN_SITES,
  type Files,
  fanDifficulty,
  fanFile,
  fanSource,
  filesAt,
  keptName,
} from "../fancharts";
import { chartDataFile, fetchBytes, gameFile } from "../game";
import { useFormat, useT } from "../i18n";
import { useLiveData } from "../live";
import { LEVELS, type LevelName } from "../modules";
import { type Chart, parseChart } from "../player/chart";
import { loadArt } from "../player/render";
import { CARDS, getReplayInfo, type ReplayInfo, replayInfoPath, tagOf } from "../plays";
import { drawFingers, toPlay } from "../replay-play";
import { playLink, replayLink } from "../rooms";
import { useSave } from "../save-context";
import { headT, pageMeta, SITE } from "../seo";
import { PlaySearch } from "../share";
import { topics } from "../topics";

// only admins download it
const ReplayPanel = lazy(() =>
  import("../components/admin/replay").then(({ ReplayPanel }) => ({ default: ReplayPanel })),
);

// what a replay was played on: a chart of the game, or a fan chart with the files the site kept of it
function playedOn(info: ReplayInfo) {
  const { fan } = info;
  if (fan)
    return {
      title: fan.title,
      artist: fan.composer,
      constant: fan.difficulty,
      // the site never serves a file a player sent
      chart: fan.site === "file" ? "" : `/fan/${fan.file}.phc`,
      background: fanFile(fan.file, "cover.jpg"),
      music: fanFile(fan.file, "song.webm"),
    };
  const song = catalogSong(info.song);
  return (
    song && {
      title: song.title,
      artist: song.artist,
      constant: song.constants[LEVELS.indexOf(info.level as LevelName)] ?? 0,
      chart: chartDataFile(info.song, info.chart),
      background: gameFile(`/covers/${song.id}.avif`),
      music: gameFile(`/music/${song.id}.webm`),
    }
  );
}

// link previews show who played what (server/cards/)
export const Route = createFileRoute("/replays/$id")({
  validateSearch: PlaySearch,
  loader: async ({ params }) => {
    const info = await getReplayInfo({ data: params.id });
    const on = info && playedOn(info);
    if (!info || !on) throw notFound();
    return { info, on };
  },
  head: ({ params, loaderData, match }) => {
    const { locale } = headT(match);
    if (!loaderData) return {};
    const { info, on } = loaderData;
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
        description: `${on.artist} · ${info.level} ${fanDifficulty(on.constant)} · ${score7(info.total)} · ${info.accuracy.toFixed(2)}%${modifiers}`,
        path: `/replays/${params.id}`,
        locale,
        themeColor: info.themeColor,
        image: {
          url: `${SITE}/og/replay/${params.id}.png`,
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
  const { t: startAt } = Route.useSearch();
  const loaded = Route.useLoaderData();
  // its status shows up once the worker judged it
  const { info, on } = useLiveData(
    loaded.info.status === "pending" && {
      path: replayInfoPath(id),
      topics: [topics.player(loaded.info.player.id)],
    },
    loaded,
    (raw: ReplayInfo, current) => ({
      ...current,
      info: { ...raw, themeColor: current.info.themeColor },
    }),
  );
  const t = useT();
  const format = useFormat();
  const { home } = useSave();
  const [replay, setReplay] = useState<Judged>();
  const [chart, setChart] = useState<{
    raw: RawChart;
    parsed: Chart;
    strains: Float64Array;
    files?: Files;
  }>();
  const { fan } = info;
  const file = on.chart;
  const hash = fan?.file;
  const placedByFans = fan !== undefined && fan.site !== "phigrospp";
  const [error, setError] = useState<string>();
  // raised by the retry button, to load the replay again
  const [attempt, setAttempt] = useState(0);
  const watch = useRef<Watch>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt only asks for another load
  useEffect(() => {
    let live = true;
    setReplay(undefined);
    setChart(undefined);
    setError(undefined);
    if (!file) return;
    Promise.all([fetchBytes(`/api/replays/${encodeURIComponent(id)}`), fetchBytes(file), loadArt()])
      .then(([sent, data]) => {
        if (!live) return;
        // judged like the game did, on the chart as it was played, which is also the one drawn
        const replay = judge(data, sent, true);
        const { mods, seed, mirror } = replay.header;
        const raw = modChart(data, mods, seed, mirror === 1);
        setReplay(replay);
        setChart({
          raw,
          parsed: parseChart(raw, placedByFans),
          strains: strainsOf(data),
          files:
            hash === undefined
              ? undefined
              : filesAt(raw, (kind, _, place) => fanFile(hash, keptName(kind, place))),
        });
      })
      .catch((reason: Error) => live && setError(t.player.loadError(reason.message)));
    return () => {
      live = false;
    };
  }, [id, file, hash, placedByFans, t, attempt]);

  const level = info.level;
  const overlay = useMemo(() => replay && drawFingers(replay.header, replay.frames), [replay]);
  const play = useMemo(
    () => replay && chart && toPlay(chart.raw, chart.parsed, replay.result, replay.header),
    [replay, chart],
  );

  return (
    // its head has up to three lines, the player's controls still end above the fold
    <Page className="[--head:8.75rem]">
      <PlayerHead
        back={
          fan ? (
            <ToBack
              to="/leaderboard/fan/$id"
              params={{ id: fan.board }}
              aria-label={t.tabs.leaderboard}
            />
          ) : (
            <ToBack
              to="/charts/$id/plays/$level"
              params={{ id: info.song, level }}
              aria-label={t.tabs.leaderboard}
            />
          )
        }
        title={
          fan ? (
            on.title
          ) : (
            <Link to="/charts/$id" params={{ id: info.song }} className="hover:text-glow">
              {on.title}
            </Link>
          )
        }
        end={
          <p className="flex flex-wrap items-baseline gap-x-3.5 max-sm:w-full max-sm:gap-x-2 max-sm:text-sm">
            <span
              className="text-3xl leading-none sm:text-4xl sm:leading-none"
              title={info.mods ? score7(info.score) : undefined}
            >
              {score7(info.total)}
            </span>
            {info.mods > 0 && (
              <span className="inline-flex items-center gap-1.5 text-dim">
                {multiplierLabel(info.mods)}
                <Modifiers mods={info.mods} />
              </span>
            )}
            <span className="text-dim">{info.accuracy.toFixed(2)}%</span>
            {info.timing !== null && (
              <span className="text-dim">
                {t.song.timing} <Timing timing={info.timing} />
              </span>
            )}
            <Rank score={info.score} fc={info.fc} className="text-3xl max-sm:ms-auto sm:text-4xl" />
          </p>
        }
      >
        <p className="text-dim">
          <Difficulty level={level} /> {fanDifficulty(on.constant)} · {format.date(info.date)}
          {fan && (
            <>
              {" · "}
              {t.player.chartedBy(fan.charter)}
              {" · "}
              <DocumentLink href={fanSource(fan)} rel="noreferrer" target="_blank">
                {t.leaderboard.fanOn(FAN_SITES[fan.site])}
              </DocumentLink>
            </>
          )}
        </p>
        <div className="flex basis-full flex-wrap items-center gap-x-3 gap-y-1 text-dim">
          <PlayerTag player={info.player} />
          <PlayStatusLabel status={info.status} />
          {t.song.playedWith(info.phigrospp)}
          <GameLink as={DocumentLink} href={replayLink(id)}>
            {t.song.watchInGame}
          </GameLink>
          {replay && (
            <GameLink
              as={DocumentLink}
              href={playLink(info.song, level, info.mods, replay.header.seed, fan?.file)}
            >
              {t.song.playInGame}
            </GameLink>
          )}
        </div>
      </PlayerHead>
      {fan?.kept === false ? (
        <Note>
          {fan.site === "file" ? t.player.fileOnly : t.player.noSong(FAN_SITES[fan.site])}
        </Note>
      ) : chart ? (
        <>
          <ChartPlayer
            key={id}
            chart={chart.parsed}
            strains={chart.strains}
            background={on.background}
            music={on.music}
            title={on.title}
            level={`${level}  Lv.${Math.floor(on.constant)}`}
            startAt={startAt}
            files={chart.files}
            overlay={overlay}
            play={play}
            chartKey={fan ? fan.file : `${info.song}.${level}`}
            watch={watch}
          />
          {replay && play && (
            <ReplayStats
              replay={replay}
              play={play}
              duration={chart.parsed.duration}
              watch={watch}
            />
          )}
        </>
      ) : (
        <PlayerWaiting error={error} retry={() => setAttempt(attempt + 1)} />
      )}
      {home?.profile.roles.includes("admin") && (
        <Suspense>
          <ReplayPanel key={info.status} id={id} />
        </Suspense>
      )}
    </Page>
  );
}
