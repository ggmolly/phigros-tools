import { createFileRoute, createLink } from "@tanstack/react-router";
import { ArrowRight, Cover, cx, Empty, Header, HeaderLine, HeaderTitle, Users } from "judgeline";
import type { ComponentProps, ReactNode } from "react";
import { catalogSong } from "../catalog";
import { Page, PageHead } from "../components/chrome";
import { ToText } from "../components/links";
import { ShowMore, usePages } from "../components/player";
import { DATE_TIME, Section } from "../components/primitives";
import { RoomChartLabel, RoomName, Status } from "../components/rooms";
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
    <Page className="space-y-4">
      <PageHead
        title={t.tabs.rooms}
        intro={
          <>
            {t.rooms.intro} <ToText to="/phigrospp">{t.rooms.make}</ToText>
          </>
        }
      />
      {open.length === 0 ? (
        <Section>
          <Empty>
            <Users />
            {t.rooms.empty}
          </Empty>
        </Section>
      ) : (
        <ul className={ENTRIES}>
          {open.map((room) => (
            <ToEntry
              key={room.id}
              to="/rooms/$id"
              params={{ id: room.id }}
              song={room.chart?.file ? undefined : room.chart?.song}
              level={2}
              heading={<RoomName name={room.name} locked={room.locked} />}
              end={
                <>
                  {room.playing && <Status live>{t.rooms.playing}</Status>}
                  {t.rooms.players(room.players, roomSize(room))}
                </>
              }
            >
              <p className="-ms-1 truncate ps-1">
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
            </ToEntry>
          ))}
        </ul>
      )}
      {tournaments.length > 0 && (
        <Entries id="tournaments" title={t.tournaments.title}>
          {tournaments.map(({ id, name, host, state, paused, players, size, winner }) => (
            <ToEntry
              key={id}
              to="/tournaments/$id"
              params={{ id }}
              search={{ code: undefined }}
              heading={name}
              end={
                <>
                  <Status live={state === "running" && !paused}>
                    {t.tournaments.states[paused ? "paused" : state]}
                  </Status>
                  {`${players} ${t.leaderboard.players}`}
                </>
              }
            >
              <p className="truncate">
                {state === "done" ? winner && t.rooms.duel.wins(winner.name) : roundOf(t, { size })}
              </p>
              <p className="truncate">{t.tournaments.hosted(host.name)}</p>
            </ToEntry>
          ))}
        </Entries>
      )}
      {played.shown.items.length > 0 && (
        <>
          <Entries id="rooms-played" title={t.rooms.played}>
            {played.shown.items.map((room) => (
              <ToEntry
                key={room.id}
                to="/rooms/$id"
                params={{ id: room.id }}
                song={room.songs[0]}
                heading={room.name}
                end={
                  <>
                    {t.rooms.matchCount(room.matches)}
                    <time className="text-dim" dateTime={new Date(room.last).toISOString()}>
                      {format.date(room.last, DATE_TIME)}
                    </time>
                  </>
                }
              >
                <p className="truncate">
                  {room.songs.map((song) => catalogSong(song)?.title ?? song).join(", ")}
                </p>
                <p className="truncate">{room.players.map((player) => player.name).join(", ")}</p>
              </ToEntry>
            ))}
          </Entries>
          <ShowMore pages={played} />
        </>
      )}
    </Page>
  );
}

const ENTRIES =
  "grid grid-cols-[repeat(auto-fit,minmax(min(100%,32rem),1fr))] gap-x-5 gap-y-3 px-3";

function Entries({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <Header className="mt-6 mb-3">
        <HeaderTitle id={id}>{title}</HeaderTitle>
        <HeaderLine />
      </Header>
      <ul className={ENTRIES}>{children}</ul>
    </section>
  );
}

// a narrow row keeps its width for the name: `end` goes under it
const ToEntry = createLink(function Entry({
  song,
  heading,
  level = 3,
  end,
  className,
  children,
  ...props
}: ComponentProps<"a"> & {
  song?: string;
  heading: ReactNode;
  level?: 2 | 3;
  end: ReactNode;
}) {
  return (
    <li className="@container grid animate-rise stagger grid-cols-1">
      <a
        {...props}
        className={cx(
          "group plate plate-[rgb(0_0_0/0.45)] hover:plate-glass flex flex-wrap items-center gap-x-4 gap-y-1.5 px-6 py-3 @lg:flex-nowrap",
          className,
        )}
      >
        {song && (
          <Cover className="h-14 w-24">
            <img
              src={gameFile(`/covers/${song}.thumb.avif`)}
              alt=""
              loading="lazy"
              onError={(event) => {
                event.currentTarget.parentElement!.hidden = true;
              }}
            />
          </Cover>
        )}
        <div className="min-w-0 flex-1 text-dim">
          <HeaderTitle level={level} className="truncate text-2xl text-white">
            {heading}
          </HeaderTitle>
          {children}
        </div>
        <div className="flex basis-full items-center gap-3 whitespace-nowrap @lg:basis-auto @lg:flex-col @lg:items-end @lg:gap-1">
          {end}
        </div>
        <ArrowRight className="size-5 text-dim group-hover:text-white @max-lg:hidden" />
      </a>
    </li>
  );
});
