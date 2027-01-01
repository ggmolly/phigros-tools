import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { catalogSong } from "../catalog";
import { Arrow, BackLink } from "../components/arrow";
import { Page } from "../components/chrome";
import { DuelBoard } from "../components/duel";
import { GameLink } from "../components/game-link";
import { Share, score7 } from "../components/primitives";
import { RoomWatch, useRoomWatch, WatchDialog } from "../components/room-watch";
import { Lobby, Matches, RoomName, Standings } from "../components/rooms";
import { roundOf } from "../components/tournament";
import { useT } from "../i18n";
import { useLive, useLiveData } from "../live";
import { CARDS, type PlayerName, tagOf } from "../plays";
import {
  getRoom,
  type RoomChart,
  type RoomPage as RoomPageData,
  type RoomPlayer,
  roomLink,
  roomPath,
  roomSize,
} from "../rooms";
import { headT, pageMeta, SITE } from "../seo";
import { topics } from "../topics";

// a room changes all the time and is its players' own, so it stays out of search results. its link previews show its
// latest match (server/cards/)
export const Route = createFileRoute("/rooms/$id")({
  loader: async ({ params }) => {
    const page = await getRoom({ data: params.id });
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData: page, match }) => {
    const { locale, t } = headT(match);
    if (!page) return {};
    const latest = page.matches[0];
    const title = `${page.name} · ${t.tabs.rooms}`;
    const description = latest
      ? t.rooms.latest(
          `${catalogSong(latest.song)?.title ?? latest.song} (${latest.level})`,
          latest.plays
            .map(({ rank, player, total }) => `${rank}. ${tagOf(player)} ${score7(total)}`)
            .join(" · "),
        )
      : page.open?.locked
        ? t.rooms.private
        : page.open
          ? t.rooms.players(page.open.players, roomSize(page.open))
          : t.rooms.closed;
    return {
      meta: pageMeta({
        title,
        description,
        path: `/rooms/${page.id}`,
        locale,
        themeColor: page.themeColor,
        // the query skips any cached card from before the latest match
        image: {
          url: `${SITE}/og/room/${page.id}.png?${latest?.id ?? 0}`,
          ...CARDS.replay,
          alt: title,
        },
        noindex: true,
      }),
    };
  },
  component: RoomPage,
});

const MATCH_SHOWN = 3000; // ms a followed play stays once its match is over

// the room's chart as a player plays it: at the level and with the modifiers they picked
const played = (chart: RoomChart, seat: { level: string; mods: number }): RoomChart => ({
  ...chart,
  level: seat.level,
  mods: seat.mods,
});

function RoomPage() {
  const loaded = Route.useLoaderData();
  const { id } = Route.useParams();
  const page = useLiveData(
    { path: roomPath(id), topics: [topics.room(id), topics.rooms] },
    loaded,
    (raw: RoomPageData, current) => ({ ...raw, themeColor: current.themeColor }),
  );
  const t = useT();
  // the room as the server last sent it, until a push of the page (a match ended, the room closed)
  const [room, setRoom] = useState(page.room);
  const [from, setFrom] = useState(page);
  if (from !== page) {
    setFrom(page);
    setRoom(page.room);
  }
  // a room playing sends its view every second, between the pushes of the page
  useLive([topics.room(id)], (event, data) => {
    if (event === "room") setRoom(JSON.parse(data));
  });
  // watching it, the room comes from its own socket, with a password too
  const watching = useRoomWatch(page.id);
  const live = watching.room;
  const shown = live ?? room;
  const [asking, setAsking] = useState(false);
  const [followed, setFollowed] = useState<{ player: PlayerName; chart: RoomChart; at: number }>();
  const followSeat = (seat?: RoomPlayer) => {
    // a fan chart is never on this site: its plays show as scores only
    if (live?.chart && !live.chart.file && seat)
      setFollowed({ player: seat.player, chart: played(live.chart, seat), at: Date.now() });
  };
  const follow = (id: string) => followSeat(live?.players.find((each) => each.player.id === id));
  // each match starts by following its first player
  const [was, setWas] = useState(false);
  if (live && live.playing !== was) {
    setWas(live.playing);
    if (live.playing) followSeat(live.players.find((seat) => seat.playing));
  }
  const { follow: hear } = watching;
  useEffect(() => {
    hear(followed?.player.id ?? "");
  }, [followed, hear]);
  // a match over, its play closes once the last of it showed (the live view runs a moment behind)
  const over = live?.playing === false && followed !== undefined;
  useEffect(() => {
    if (!over) return;
    const timer = setTimeout(() => setFollowed(undefined), MATCH_SHOWN);
    return () => clearTimeout(timer);
  }, [over]);
  const playing = shown?.playing ?? page.open?.playing;
  const players = shown
    ? shown.players.filter((seat) => !seat.watching).length
    : page.open?.players;
  return (
    <Page className="room-page">
      <div className="chart-player-bar">
        <BackLink to="/rooms">{t.tabs.rooms}</BackLink>
        <div className="chart-player-heading">
          <h1 className="panel-title">
            <RoomName name={shown?.name ?? page.name} locked={!!page.open?.locked} />
          </h1>
          <p className="meta mod-facts">
            <span>
              {page.open ? t.rooms.players(players ?? 0, roomSize(page.open)) : t.rooms.closed}
            </span>
            {page.bracket && <span>{roundOf(t, page.bracket)}</span>}
            {playing && <span>{t.rooms.playing}</span>}
            {!!shown?.watchers && <span>{t.rooms.watchers(shown.watchers)}</span>}
          </p>
        </div>
        <span className="room-actions">
          {page.open && (
            <GameLink className="btn" href={roomLink(page.id)}>
              {t.rooms.join} <Arrow />
            </GameLink>
          )}
          {page.open && !live && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => (page.open?.locked ? setAsking(true) : watching.watch(""))}
            >
              {t.rooms.watch}
            </button>
          )}
          {page.bracket && (
            <Link
              to="/tournaments/$id"
              params={{ id: page.bracket.tournament }}
              className="btn btn-ghost"
            >
              {t.tournaments.bracket}
            </Link>
          )}
          <Share />
        </span>
      </div>
      <WatchDialog
        open={asking && !live}
        error={watching.error}
        onWatch={watching.watch}
        onClose={() => setAsking(false)}
      />
      {watching.error === "full" && !asking && <p className="meta">{t.rooms.tooMany}</p>}
      {page.open?.locked && !live && (
        <section className="panel">
          <p className="meta">{t.rooms.private}</p>
        </section>
      )}
      {live && followed && (
        <RoomWatch
          key={followed.at}
          chart={followed.chart}
          player={followed.player}
          frames={watching.frames}
        />
      )}
      {shown?.duel && <DuelBoard duel={shown.duel} seats={shown.players} />}
      {shown && (
        <Lobby
          room={shown}
          following={followed?.player.id}
          onFollow={live && !live.chart?.file ? follow : undefined}
        />
      )}
      {page.standings.length > 0 && <Standings standings={page.standings} />}
      {page.matches.length > 0 && <Matches matches={page.matches} />}
    </Page>
  );
}
