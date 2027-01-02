import { Button, cx, Icon, LongTable, Plate, TableCell, TableHeader, TableRow } from "judgeline";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { catalogSong } from "../catalog";
import { totalOf } from "../coo";
import { useFormat, useT } from "../i18n";
import type { PlayerName } from "../plays";
import { byRank, type Match, type RoomChart, type RoomView, type Standing } from "../rooms";
import { PageHead } from "./chrome";
import { ToBack } from "./links";
import { Modifiers } from "./modifiers";
import { ChartName, Watch } from "./player";
import { Place, PlayerTag, PlayStatusLabel } from "./plays";
import { DATE_TIME, Difficulty, Rank, Scroll, Section, Share, score7 } from "./primitives";

type Chart = { level: string; mods: number };

// lucide's lock and crown
const LOCK =
  "M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2M7 11V7a5 5 0 0 1 10 0v4";
const CROWN =
  "M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294zM5 21h14";

function Mark({ d, label, className }: { d: string; label: string; className: string }) {
  return (
    <Icon role="img" aria-hidden={undefined} aria-label={label} className={className}>
      <title>{label}</title>
      <path d={d} />
    </Icon>
  );
}

/** What a room or a tournament is, before what can be done with it. */
export function RoomHead({
  title,
  facts,
  children,
}: {
  title: ReactNode;
  facts: (string | false | undefined)[];
  children: ReactNode;
}) {
  const t = useT();
  return (
    <>
      <ToBack to="/rooms" className="ms-1">
        {t.tabs.rooms}
      </ToBack>
      <PageHead
        title={title}
        intro={
          <span className="flex flex-wrap gap-x-4">
            {facts.map((fact) => fact && <span key={fact}>{fact}</span>)}
          </span>
        }
      >
        {children}
        <Share />
      </PageHead>
    </>
  );
}

export function Status({ live, children }: { live?: boolean; children: ReactNode }) {
  return (
    <Plate
      className={cx("font-medium text-xs", live ? "plate-glow text-ink" : "plate-fill text-dim")}
    >
      {children}
    </Plate>
  );
}

export function RoomName({ name, locked }: { name: string; locked: boolean }) {
  const t = useT();
  return (
    <>
      {name}
      {locked && (
        <Mark
          d={LOCK}
          label={t.rooms.password}
          className="ms-1.5 inline size-[0.8em] align-[-0.05em] text-dim"
        />
      )}
    </>
  );
}

export function RoomChartLabel({ chart }: { chart: RoomChart }) {
  return (
    <span className="inline-flex max-w-full items-center gap-3 align-middle">
      <Difficulty level={chart.level} />
      <span className="truncate">
        {catalogSong(chart.song)?.title ?? chart.title ?? chart.song}
      </span>
      <Modifiers mods={chart.mods} />
    </span>
  );
}

// the player's column takes the width the others leave
const NARROW = "w-px whitespace-nowrap";
const END = `${NARROW} text-end`;

// the first `text` headings are over text (the last of them over players), the rest over numbers
export function Headings({ names, text = 2 }: { names: string[]; text?: number }) {
  return (
    <thead>
      <TableRow>
        {names.map((name, index) => (
          <TableHeader
            key={name}
            className={index < text - 1 ? NARROW : index < text ? undefined : END}
          >
            {name}
          </TableHeader>
        ))}
      </TableRow>
    </thead>
  );
}

export function Num({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <TableCell className={`${END} px-4 text-lg`} title={title}>
      {children}
    </TableCell>
  );
}

export function Table({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Scroll aria-label={label}>
      <LongTable>{children}</LongTable>
    </Scroll>
  );
}

export function Player({
  player,
  host,
  cut,
}: {
  player: PlayerName;
  host?: boolean;
  /** cuts a long name instead of scrolling the table */
  cut?: boolean;
}) {
  const t = useT();
  return (
    <TableCell className={cx("whitespace-nowrap px-4", cut && "max-w-0")}>
      <PlayerTag player={player}>
        {host && (
          <Mark
            d={CROWN}
            label={t.rooms.host}
            className="size-5 fill-phi text-phi drop-shadow-[0_0_0.25rem_rgb(245_242_91/0.5)]"
          />
        )}
      </PlayerTag>
    </TableCell>
  );
}

const SLIDE = { duration: 500, easing: "cubic-bezier(0.85, 0, 0.15, 1)" }; // --ease-wipe of theme.css

// rows slide to their new place when `order` changes, found by data-key, and rows moving up glow
function useSlide(order: string) {
  const body = useRef<HTMLTableSectionElement>(null);
  const tops = useRef(new Map<string, number>());
  // biome-ignore lint/correctness/useExhaustiveDependencies: the rows are measured again when their order changes
  useLayoutEffect(() => {
    const before = tops.current;
    tops.current = new Map();
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const row of body.current?.rows ?? []) {
      const key = row.dataset.key ?? "";
      tops.current.set(key, row.offsetTop);
      const moved = (before.get(key) ?? row.offsetTop) - row.offsetTop;
      if (!moved || still) continue;
      const lit = moved > 0 ? [{ background: "rgb(255 255 255 / 0.12)" }] : [];
      row.animate([{ translate: `0 ${moved}px` }, ...lit, { translate: "0 0" }], SLIDE);
    }
  }, [order]);
  return body;
}

export function Lobby({
  room,
  following,
  onFollow,
}: {
  room: RoomView;
  following?: string;
  onFollow?: (player: string) => void;
}) {
  const t = useT();
  const picks = room.playing && onFollow;
  const players =
    room.playing && room.chart ? room.players.toSorted(byRank(room.chart.song)) : room.players;
  const rows = useSlide(players.map((seat) => seat.player.id).join());
  return (
    <Section
      title={
        room.chart ? (
          catalogSong(room.chart.song) ? (
            <ChartName chart={room.chart} />
          ) : (
            <RoomChartLabel chart={room.chart} />
          )
        ) : room.duel ? (
          t.leaderboard.players
        ) : (
          t.rooms.picking
        )
      }
      end={room.playing && <Status live>{t.rooms.playing}</Status>}
    >
      <Table label={t.leaderboard.players}>
        {room.playing ? (
          <Headings
            names={["#", t.song.player, t.song.score, t.song.acc, ...(picks ? [""] : [])]}
          />
        ) : (
          <Headings names={[t.song.player, ""]} text={1} />
        )}
        <tbody ref={rows}>
          {players.map((seat, index) => {
            const host = seat.player.id === room.host;
            // in the match, or done with it
            const scored = seat.playing || seat.score > 0;
            const out = seat.away
              ? t.rooms.away
              : seat.watching
                ? t.rooms.spectating
                : seat.downloading
                  ? t.rooms.downloading
                  : seat.able
                    ? t.rooms.waiting
                    : t.rooms.missing;
            return (
              <TableRow key={seat.player.id} data-key={seat.player.id}>
                {room.playing && <Place rank={index + 1} />}
                <Player player={seat.player} host={host} cut={!room.playing} />
                {room.playing ? (
                  scored ? (
                    <>
                      <Num>{score7(totalOf(seat.score, seat.mods))}</Num>
                      <Num>{seat.accuracy.toFixed(2)}%</Num>
                    </>
                  ) : (
                    <TableCell className={`${END} px-4 text-dim`} colSpan={2}>
                      {out}
                    </TableCell>
                  )
                ) : (
                  <TableCell className={`${END} px-4 text-dim`}>
                    {room.chart && !seat.watching && <Picked play={seat} chart={room.chart} />}{" "}
                    {seat.able && !seat.watching && !seat.away
                      ? (!host || room.duel) && (
                          <Status live={seat.ready}>
                            {seat.ready ? t.rooms.ready : t.rooms.notReady}
                          </Status>
                        )
                      : out}
                  </TableCell>
                )}
                {picks && (
                  <TableCell className={`${END} px-4`}>
                    {seat.playing && (
                      <Button
                        look={seat.player.id === following ? "white" : "glass"}
                        aria-pressed={seat.player.id === following}
                        onClick={() => onFollow(seat.player.id)}
                      >
                        {t.rooms.watch}
                      </Button>
                    )}
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </tbody>
      </Table>
    </Section>
  );
}

function Picked({ play, chart }: { play: Chart; chart: Chart }) {
  if (play.level === chart.level && play.mods === chart.mods) return null;
  return (
    <span className="inline-flex items-center gap-2 align-middle">
      <Difficulty level={play.level} />
      <Modifiers mods={play.mods} />
    </span>
  );
}

export function Standings({ standings }: { standings: Standing[] }) {
  const t = useT();
  const format = useFormat();
  return (
    <Section title={t.rooms.standings}>
      <Table label={t.rooms.standings}>
        <Headings names={["#", t.song.player, t.rooms.wins, t.rooms.matches, t.rooms.total]} />
        <tbody>
          {standings.map((standing, index) => (
            <TableRow key={standing.player.id}>
              <Place rank={index + 1} />
              <Player player={standing.player} />
              <Num>{format.number(standing.wins)}</Num>
              <Num>{format.number(standing.matches)}</Num>
              <Num>{format.number(standing.total)}</Num>
            </TableRow>
          ))}
        </tbody>
      </Table>
    </Section>
  );
}

export function Matches({ matches }: { matches: Match[] }) {
  const t = useT();
  const format = useFormat();
  const headings = [
    "#",
    t.song.player,
    t.song.score,
    t.song.acc,
    t.profile.maxCombo,
    "Perfect",
    "Good",
    "Bad",
    "Miss",
    t.song.rank,
    "",
  ];
  return (
    <Section title={t.rooms.matches} note={format.number(matches.length)}>
      {matches.map((match) => (
        <article key={match.id} className="not-last:mb-6">
          <header className="mb-1 flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
            <h3 className="min-w-0 text-lg">
              <ChartName chart={match} />
            </h3>
            <time className="text-dim" dateTime={new Date(match.date).toISOString()}>
              {format.date(match.date, DATE_TIME)}
            </time>
          </header>
          <Table label={catalogSong(match.song)?.title ?? match.song}>
            <Headings names={headings} />
            <tbody>
              {match.plays.map((play) => (
                <TableRow key={play.player.id}>
                  <Place rank={play.rank} />
                  <Player player={play.player} />
                  <Num title={play.mods ? score7(play.score) : undefined}>
                    <Picked play={play} chart={match} /> {score7(play.total)}
                  </Num>
                  <Num>{play.accuracy.toFixed(2)}%</Num>
                  <Num>{play.maxcombo}</Num>
                  <Num>{play.perfect}</Num>
                  <Num>{play.good}</Num>
                  <Num>{play.bad}</Num>
                  <Num>{play.miss}</Num>
                  <TableCell className={`${END} px-4`}>
                    <Rank score={play.score} fc={play.bad + play.miss === 0} />{" "}
                    {play.verified != null && (
                      <PlayStatusLabel status={play.verified ? "verified" : "unverified"} />
                    )}
                  </TableCell>
                  {/* wide without a replay too, so every match's columns line up */}
                  <TableCell className={`${END} min-w-24 px-4`}>
                    {play.replay && <Watch replay={play.replay} />}
                  </TableCell>
                </TableRow>
              ))}
            </tbody>
          </Table>
        </article>
      ))}
    </Section>
  );
}
