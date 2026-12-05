import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { catalogSong } from "../catalog";
import { Arrow } from "../components/arrow";
import { SiteHeader } from "../components/chrome";
import { ShowMore, usePages } from "../components/player";
import { DATE_TIME } from "../components/primitives";
import { RoomChartLabel, RoomName } from "../components/rooms";
import { gameFile } from "../game";
import { useFormat, useT } from "../i18n";
import { useLiveReload } from "../live";
import { fetchPlayedRooms, getRooms, ROOM_PLAYERS } from "../rooms";
import { headT, pageHead } from "../seo";
import { topics } from "../topics";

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

/** The open rooms of Phigros++, the fullest first, then the rooms that played, each row leading to its room. */
function RoomsPage() {
  const { open, played } = Route.useLoaderData();
  const t = useT();
  const format = useFormat();
  const pages = usePages(played, played, fetchPlayedRooms);
  useLiveReload([topics.rooms]);
  return (
    <>
      <SiteHeader />
      <main className="app-shell rooms-page">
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
            <Row key={room.id} id={room.id} song={room.chart?.song}>
              <h2 className="room-name">
                <RoomName name={room.name} locked={room.locked} />
              </h2>
              <p className="meta room-on">
                {room.locked ? (
                  t.rooms.password
                ) : room.chart ? (
                  <RoomChartLabel chart={room.chart} />
                ) : (
                  t.rooms.picking
                )}
              </p>
              <p className="room-count">
                {room.playing && <span className="status status-verified">{t.rooms.playing}</span>}
                {t.rooms.players(room.players, ROOM_PLAYERS)}
              </p>
            </Row>
          ))}
        </ul>
        {pages.shown.items.length > 0 && (
          <section className="rooms-played" aria-labelledby="rooms-played">
            <h2 id="rooms-played" className="panel-title">
              {t.rooms.played}
            </h2>
            <ul className="rooms">
              {pages.shown.items.map((room) => (
                <Row key={room.id} id={room.id} song={room.songs[0]}>
                  <h3 className="room-name">{room.name}</h3>
                  <p className="meta room-on">
                    {room.songs.map((song) => catalogSong(song)?.title ?? song).join(" · ")}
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
            <ShowMore pages={pages} />
          </section>
        )}
      </main>
    </>
  );
}

/** A room in a list: the cover of what it plays or played last, then what `children` say of it. */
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
