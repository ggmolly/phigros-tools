import { Link } from "@tanstack/react-router";
import {
  Check,
  Cover,
  Cross,
  cx,
  Empty,
  LongTable,
  Plate,
  Play as PlayIcon,
  TableCell,
  TableHeader,
  TableRow,
  Tabs,
} from "judgeline";
import type { ReactNode } from "react";
import * as v from "valibot";
import { catalogSong } from "../catalog";
import { FAN_SITES, type FanChart, fanThumb } from "../fancharts";
import { gameFile } from "../game";
import { useFormat, useT } from "../i18n";
import type { Board, Play, PlayerName, PlayStatus, ReplayInfo } from "../plays";
import { LAST_PAGE, tagNumber, tagOf } from "../plays";
import { ToBack, ToButton, ToMore, ToTab, ToText } from "./links";
import { Modifiers } from "./modifiers";
import {
  Avatar,
  Difficulty,
  Note,
  Rank,
  RoleTags,
  Scroll,
  Section,
  score7,
  TableHead,
} from "./primitives";

/** who leads a ranking, as its link preview says it */
export const rankedText = (plays: Pick<Play, "rank" | "player" | "total">[]) =>
  plays
    .slice(0, 8)
    .map(({ rank, player, total }) => `${rank}. ${tagOf(player)} ${score7(total)}`)
    .join(" · ");

export function PlayerTag({ player, children }: { player: PlayerName; children?: ReactNode }) {
  return (
    <Link
      to="/players/$id"
      params={{ id: player.id }}
      className="inline-flex max-w-full items-center gap-2.5 align-middle hover:text-glow"
    >
      <Avatar name={player.avatar} className="size-7" />
      <span className="truncate">
        {player.name}
        <span className="text-dim">#{tagNumber(player.number)}</span>
      </span>
      <RoleTags roles={player.roles} />
      {children}
    </Link>
  );
}

const CHART = "inline-flex max-w-full items-center gap-3 align-middle hover:text-glow";

function Thumb({ src }: { src: string }) {
  return (
    <Cover className="h-7 w-13">
      {/* its site's own picture: Phira answers nothing to a request that says where it's from */}
      <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" />
    </Cover>
  );
}

// a fan chart is told from the game's by its charter and its site, under its title
export function FanLink({ chart }: { chart: FanChart }) {
  return (
    <Link to="/leaderboard/fan/$id" params={{ id: chart.board }} className={CHART}>
      <Thumb src={fanThumb(chart)} />
      <span className="grid min-w-0 py-1 leading-tight">
        <span className="truncate">{chart.title}</span>
        <span className="truncate text-dim text-sm">
          {chart.charter} · {FAN_SITES[chart.site]}
        </span>
      </span>
    </Link>
  );
}

export function ChartLink({
  song,
  level,
  verified,
}: {
  song: string;
  level: string;
  verified?: boolean;
}) {
  return (
    <Link
      to="/charts/$id/plays/$level"
      params={{ id: song, level }}
      search={{ verified: verified || undefined }}
      className={CHART}
    >
      <Thumb src={gameFile(`/covers/${song}.thumb.avif`)} />
      <span className="truncate">{catalogSong(song)?.title ?? song}</span>
    </Link>
  );
}

/** The top of a chart's leaderboard: the way back, its picture and title, a line about it and what is at its end. */
export function ChartHead({
  back,
  image,
  title,
  note,
  children,
}: {
  back: ReactNode;
  image: string;
  title: ReactNode;
  note: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 px-2">
      {back}
      <div className="flex min-w-0 flex-1 basis-72 items-center gap-4">
        <Cover className="h-14 w-26">
          <img src={image} alt="" referrerPolicy="no-referrer" />
        </Cover>
        <div className="min-w-0">
          <h1 className="wrap-break-word text-2xl leading-tight">{title}</h1>
          <p className="text-dim text-sm">{note}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

// the game's phi yellow, silver and bronze
export const PLACE_COLORS: Record<number, string> = {
  1: "text-phi",
  2: "text-[#d3dbe6]",
  3: "text-[#e2a877]",
};

export function Place({ rank }: { rank: number }) {
  const color = PLACE_COLORS[rank];
  return (
    <TableCell
      className={cx("max-md:min-w-6", color ? cx("font-semibold text-xl", color) : "text-dim")}
    >
      {rank}
    </TableCell>
  );
}

const STATUS_PLATES: Record<PlayStatus | ReplayInfo["status"], string> = {
  verified: "plate-glow text-ink",
  imported: "plate-fill text-dim",
  declared: "plate-fill text-dim",
  pending: "plate-fill text-dim",
  unverified: "plate-fill text-red",
  cheated: "plate-banned text-black",
  outdated: "plate-line",
};

export function PlayStatusLabel({ status }: { status: PlayStatus | ReplayInfo["status"] }) {
  const t = useT();
  const Icon = { verified: Check, cheated: Cross }[status as string];
  return (
    <Plate
      className={cx("cursor-help grid-flow-col gap-1 whitespace-nowrap", STATUS_PLATES[status])}
      title={t.song.replayStatusHelp[status]}
    >
      {Icon && <Icon className="size-3.5" />}
      {t.song.replayStatus[status]}
    </Plate>
  );
}

export function Unlisted() {
  const t = useT();
  return <Plate className="plate-fill text-dim">{t.profile.unlisted}</Plate>;
}

export function Timing({ timing }: { timing: number | null }) {
  const t = useT();
  if (timing === null) return <span className="text-dim">-</span>;
  return (
    <span className="cursor-help" title={t.song.timingHelp}>
      {timing.toFixed(2)}%
    </span>
  );
}

// on phones a play folds in two lines: who, the score and its grade, then the rest with their labels
const SECOND_LINE = "max-md:order-2 max-md:text-sm";
const LABELLED = `${SECOND_LINE} max-md:before:me-1 max-md:before:text-dim max-md:before:content-[attr(data-label)]`;

function PlayRow({ rank, children }: { rank?: number; children: ReactNode }) {
  return (
    <TableRow
      className={cx(
        "max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-1.5 max-md:bg-fill max-md:px-3 max-md:py-2.5 max-md:*:h-auto max-md:*:bg-clear! max-md:*:p-0 max-md:after:order-1 max-md:after:basis-full",
        rank !== undefined && rank <= 3 && "max-md:bg-white/16 md:*:bg-white/16!",
      )}
    >
      {children}
    </TableRow>
  );
}

function PlayCells({ play }: { play: Play }) {
  const t = useT();
  return (
    <>
      <Place rank={play.rank} />
      <TableCell className="max-md:min-w-0 max-md:flex-1">
        <PlayerTag player={play.player} />
      </TableCell>
      <TableCell className="whitespace-nowrap font-hud text-lg">
        <span title={play.mods ? score7(play.score) : undefined}>
          {score7(play.total)}
          <Modifiers mods={play.mods} />
        </span>
      </TableCell>
      <TableCell className={LABELLED} data-label={t.song.acc}>
        {play.accuracy.toFixed(2)}%
      </TableCell>
      <TableCell className={LABELLED} data-label={t.song.timing}>
        <Timing timing={play.timing} />
      </TableCell>
      <TableCell>
        <Rank score={play.score} fc={play.fc} />
      </TableCell>
      <TableCell className={SECOND_LINE}>
        <PlayStatusLabel status={play.status} />
      </TableCell>
    </>
  );
}

function PlayTable({
  before = [],
  after = [],
  children,
}: {
  before?: string[];
  after?: string[];
  children: ReactNode;
}) {
  const t = useT();
  const names = [
    ...before,
    "#",
    t.song.player,
    t.song.score,
    t.song.acc,
    t.song.timing,
    t.song.rank,
    t.song.status,
    ...after,
  ];
  return (
    <Scroll aria-label={t.song.plays}>
      <LongTable className="max-md:block">
        <thead className="max-md:hidden">
          <TableRow>
            {names.map((name) => (
              <TableHeader
                key={name}
                title={name === t.song.timing ? t.song.timingHelp : undefined}
              >
                {name}
              </TableHeader>
            ))}
          </TableRow>
        </thead>
        <tbody className="max-md:grid max-md:gap-1.5">{children}</tbody>
      </LongTable>
    </Scroll>
  );
}

export function PlaysTable({ plays }: { plays: Play[] }) {
  const t = useT();
  const format = useFormat();
  return (
    <PlayTable after={[t.song.played, ""]}>
      {plays.map((play) => (
        <PlayRow key={play.id} rank={play.rank}>
          <PlayCells play={play} />
          <TableCell className={cx("text-dim", SECOND_LINE, !play.date && "max-md:hidden")}>
            {play.date ? format.date(play.date) : "-"}
          </TableCell>
          <TableCell
            className={cx("max-md:order-2 max-md:ms-auto", !play.replay && "max-md:hidden")}
          >
            {play.replay && (
              <ToButton
                to="/replays/$id"
                params={{ id: play.replay }}
                look="glass"
                className="min-h-8 px-4 text-sm"
              >
                {t.song.watch}
              </ToButton>
            )}
          </TableCell>
        </PlayRow>
      ))}
    </PlayTable>
  );
}

/** A ranking whose columns share the width instead of growing past it: long names and titles end in "…". */
export function BoardTable({
  names,
  className,
  children,
}: {
  names: string[];
  className: string;
  children: ReactNode;
}) {
  return (
    <LongTable
      className={cx(
        "table-fixed [&_th]:overflow-hidden [&_:is(th,td):last-child]:text-end [&_th:last-child]:w-24 max-sm:[&_th:last-child]:w-20 max-sm:[&_:is(th,td)]:px-2",
        className,
      )}
    >
      <TableHead names={names} />
      <tbody>{children}</tbody>
    </LongTable>
  );
}

export function PlaysFrom() {
  const t = useT();
  return (
    <>
      {t.ppp.leaderboardCta} <ToText to="/phigrospp">{t.ppp.leaderboardJoin}</ToText>
    </>
  );
}

// the best play on each level of a song, `tops` holding the levels with a leaderboard and `link` linking one to it
export function TopPlays({
  tops,
  link,
}: {
  tops: { level: string; plays: Play[] }[];
  link: (level: string, children: ReactNode) => ReactNode;
}) {
  const t = useT();
  // a song nobody played yet says so, with the way to be its first
  if (!tops.some(({ plays }) => plays.length))
    return (
      <Section title={t.tabs.leaderboard}>
        <Empty>
          <PlayIcon />
          {t.song.noPlays}
          <Note>
            <PlaysFrom />
          </Note>
        </Empty>
      </Section>
    );
  return (
    <Section title={t.song.topPlays}>
      <Note>
        {t.song.fullLeaderboards}{" "}
        {tops.map(({ level }, index) => (
          <span key={level}>
            {index > 0 && " · "}
            {link(level, level)}
          </span>
        ))}
      </Note>
      <Note className="mb-3">
        <PlaysFrom />
      </Note>
      <PlayTable before={[t.song.difficulty]}>
        {tops.flatMap(({ level, plays }) =>
          plays.map((play) => (
            <PlayRow key={play.id + level}>
              <TableCell className="max-md:order-2">
                {link(level, <Difficulty level={level} />)}
              </TableCell>
              <PlayCells play={play} />
            </PlayRow>
          )),
        )}
      </PlayTable>
    </Section>
  );
}

// `name` is the search parameter holding the page, for a page with two lists
export function Pager({
  page,
  pages,
  name = "page",
  hash,
}: {
  page: number;
  pages: number;
  name?: "page" | "fpage";
  // the id of the list, when the page starts with something else
  hash?: string;
}) {
  const t = useT();
  const format = useFormat();
  if (pages <= 1) return null;
  const at = t.song.pageOf(format.number(page), format.number(pages));
  return (
    <nav className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-1" aria-label={at}>
      {page > 1 && (
        <ToBack
          to="."
          search={(search) => ({ ...search, [name]: page - 1 })}
          hash={hash}
          className="justify-self-start max-sm:px-4"
        >
          {t.song.previous}
        </ToBack>
      )}
      <span className="col-start-2 text-dim">{at}</span>
      {page < pages && (
        <ToMore
          to="."
          search={(search) => ({ ...search, [name]: page + 1 })}
          hash={hash}
          className="justify-self-end max-sm:px-4"
        >
          {t.song.next}
        </ToMore>
      )}
    </nav>
  );
}

export const RankingSearch = v.object({
  page: v.fallback(
    v.optional(
      v.pipe(
        v.unknown(),
        v.transform(Number),
        v.finite(),
        v.minValue(1),
        v.maxValue(LAST_PAGE),
        v.transform(Math.floor),
      ),
    ),
    undefined,
  ),
  verified: v.fallback(v.optional(v.boolean()), undefined),
  mods: v.fallback(v.optional(v.boolean()), undefined),
});

/** Choices that each change the page's search, and nothing of where it's scrolled to. */
export function SearchTabs({
  label,
  tabs,
}: {
  label: string;
  tabs: { name: string; current: boolean; search: object }[];
}) {
  return (
    <Tabs aria-label={label} className="my-0 min-h-9 flex-nowrap px-0">
      {tabs.map(({ name, current, search }) => (
        <ToTab
          key={name}
          to="."
          resetScroll={false}
          search={(before) => ({ ...before, ...search })}
          current={current}
          className="-my-0.5 min-h-10 px-3 text-base sm:px-4 current:text-base!"
        >
          {name}
        </ToTab>
      ))}
    </Tabs>
  );
}

export function ScopeSwitch({ board, boards = [0, 1] }: { board: Board; boards?: Board[] }) {
  const t = useT();
  const names = [t.common.all, t.song.replayStatus.verified, t.song.modifiers];
  return (
    <SearchTabs
      label={t.song.status}
      tabs={boards.map((option) => ({
        name: names[option]!,
        current: board === option,
        search: {
          verified: option === 1 || undefined,
          mods: option === 2 || undefined,
          page: undefined,
        },
      }))}
    />
  );
}
