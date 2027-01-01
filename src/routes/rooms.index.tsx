import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { catalogSong } from "../catalog";
import { Arrow } from "../components/arrow";
import { Page } from "../components/chrome";
import { ShowMore, usePages } from "../components/player";
import { DATE_TIME } from "../components/primitives";
import { RoomChartLabel, RoomName } from "../components/rooms";
import { roundOf } from "../components/tournament";
import { gameFile } from "../game";
import { useFormat, useT } from "../i18n";
import { useLiveData } from "../live";
import {
  fetchPlayedRooms,
  getRooms,
  PLAYED_ROOMS_PATH,
  ROOMS_PATH,
  rangeText,
  roomSize,
} from "../rooms";
import { headT, pageHead } from "../seo";
import { topics } from "../topics";
import { TOURNAMENTS_PATH } from "../tournaments";

export const Route = createFileRoute("/rooms/")({
  loader: () => getRooms(),
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return pageHead({
      title: t.tabs.rooms,
      description: t.rooms.description,
      path: "/rooms",
      locale,
    });
  },
  component: RoomsPage,
});

function RoomsPage() {
  const loaded = Route.useLoaderData();
  const t = useT();
  const format = useFormat();
  const open = useLiveData({ path: ROOMS_PATH, topics: [topics.rooms] }, loaded.open);
  const first = useLiveData(
    { path: PLAYED_ROOMS_PATH, topics: [topics.rooms, "room:*"] },
    loaded.played,
  );
  const tournaments = useLiveData(
    { path: TOURNAMENTS_PATH, topics: [topics.tournament("*")] },
    loaded.tournaments,
  );
  const played = usePages(first, fetchPlayedRooms, (room) => room.id);
  return (
    <Page className="rooms-page">
      <div className="leaderboard-head">
        <div>
          <h1>{t.tabs.rooms}</h1>
          <p className="ppp-cta">
            {t.rooms.intro}{" "}
            <Link to="/phigrospp" className="text-link">
              {t.rooms.make}
            </Link>
          </p>
        </div>
      </div>
      {open.length === 0 && (
        <section className="panel">
          <p className="meta">{t.rooms.empty}</p>
        </section>
      )}
      <ul className="rooms">
        {open.map((room) => (
          <Row key={room.id} id={room.id} song={room.chart?.file ? undefined : room.chart?.song}>
            <h2 className="room-name">
              <RoomName name={room.name} locked={room.locked} />
            </h2>
            <p className="meta room-on">
              {room.duel?.bracket && `${roundOf(t, room.duel.bracket)} · `}
              {room.locked ? (
                t.rooms.password
              ) : room.chart ? (
                <RoomChartLabel chart={room.chart} />
              ) : room.duel ? (
                `${t.rooms.duel.tag} ${rangeText(room.duel.range)}`
              ) : (
                t.rooms.picking
              )}
            </p>
            <p className="room-count">
              {room.playing && <span className="status status-verified">{t.rooms.playing}</span>}
              {t.rooms.players(room.players, roomSize(room))}
            </p>
          </Row>
        ))}
      </ul>
      {tournaments.length > 0 && (
        <section className="rooms-played" aria-labelledby="tournaments">
          <h2 id="tournaments" className="panel-title">
            {t.tournaments.title}
          </h2>
          <ul className="rooms">
            {tournaments.map(({ id, name, host, state, paused, players, size, winner }) => (
              <li key={id}>
                <Link
                  to="/tournaments/$id"
                  params={{ id }}
                  search={{ code: undefined }}
                  className="panel room arrow-link"
                >
                  <h3 className="room-name">{name}</h3>
                  <p className="meta room-on">
                    {state === "done"
                      ? winner && t.rooms.duel.wins(winner.name)
                      : roundOf(t, { size })}
                  </p>
                  <p className="meta room-on">{t.tournaments.hosted(host.name)}</p>
                  <p className="room-count">
                    <span
                      className={
                        state === "running" && !paused ? "status status-verified" : "status"
                      }
                    >
                      {t.tournaments.states[paused ? "paused" : state]}
                    </span>
                    {`${players} ${t.leaderboard.players}`}
                  </p>
                  <Arrow />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {played.shown.items.length > 0 && (
        <section className="rooms-played" aria-labelledby="rooms-played">
          <h2 id="rooms-played" className="panel-title">
            {t.rooms.played}
          </h2>
          <ul className="rooms">
            {played.shown.items.map((room) => (
              <Row key={room.id} id={room.id} song={room.songs[0]}>
                <h3 className="room-name">{room.name}</h3>
                <p className="meta room-on">
                  {room.songs.map((song) => catalogSong(song)?.title ?? song).join(", ")}
                </p>
                <p className="meta room-on">
                  {room.players.map((player) => player.name).join(", ")}
                </p>
                <p className="room-count">
                  {t.rooms.matchCount(room.matches)}
                  <time className="meta" dateTime={new Date(room.last).toISOString()}>
                    {format.date(room.last, DATE_TIME)}
                  </time>
                </p>
              </Row>
            ))}
          </ul>
          <ShowMore pages={played} />
        </section>
      )}
    </Page>
  );
}

function Row({ id, song, children }: { id: string; song?: string; children: ReactNode }) {
  return (
    <li>
      <Link to="/rooms/$id" params={{ id }} className="panel room arrow-link">
        {song && (
          <img
            className="room-cover"
            src={gameFile(`/covers/${song}.thumb.avif`)}
            alt=""
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
          />
        )}
        {children}
        <Arrow />
      </Link>
    </li>
  );
}
