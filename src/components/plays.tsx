import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import * as v from "valibot";
import { catalogSong } from "../catalog";
import { FAN_SITES, type FanChart, fanThumb } from "../fancharts";
import { gameFile } from "../game";
import { useFormat, useT } from "../i18n";
import type { Board, Play, PlayerName, PlayStatus, ReplayInfo } from "../plays";
import { tagNumber } from "../plays";
import { Arrow } from "./arrow";
import { Modifiers } from "./modifiers";
import { Avatar, Difficulty, Group, Rank, RoleTags, score7 } from "./primitives";

export function PlayerTag({ player, children }: { player: PlayerName; children?: ReactNode }) {
  return (
    <Link to="/players/$id" params={{ id: player.id }} className="leaderboard-player arrow-link">
      <Avatar name={player.avatar} className="leaderboard-avatar" />
      <span>
        {player.name}
        <span className="meta">#{tagNumber(player.number)}</span>
      </span>
      <RoleTags roles={player.roles} />
      {children}
      <Arrow />
    </Link>
  );
}

// a fan chart is told from the game's by its charter and its site, under its title
export function FanLink({ chart }: { chart: FanChart }) {
  return (
    <Link to="/leaderboard/fan/$id" params={{ id: chart.board }} className="chart-link arrow-link">
      {/* its site's own picture: Phira answers nothing to a request that says where it's from */}
      <img src={fanThumb(chart)} alt="" loading="lazy" referrerPolicy="no-referrer" />
      <span className="record-title">
        {chart.title}
        <span className="meta">
          {chart.charter} · {FAN_SITES[chart.site]}
        </span>
      </span>
      <Arrow />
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
      className="chart-link arrow-link"
    >
      <img src={gameFile(`/covers/${song}.thumb.avif`)} alt="" loading="lazy" />
      <span className="record-title">{catalogSong(song)?.title ?? song}</span>
      <Arrow />
    </Link>
  );
}

export function SongHeading({
  song,
  children,
}: {
  song: { id: string; title: string };
  children: ReactNode;
}) {
  return (
    <div className="chart-player-heading song-heading">
      <h1 className="panel-title">
        <Link to="/charts/$id" params={{ id: song.id }} className="song-link">
          <img src={gameFile(`/covers/${song.id}.thumb.avif`)} alt="" />
          {song.title}
          <Arrow />
        </Link>
      </h1>
      {children}
    </div>
  );
}

export function Place({ rank }: { rank: number }) {
  return <td className={rank <= 3 ? `num place place-${rank}` : "num meta"}>{rank}</td>;
}

const STATUS_ICONS: Partial<Record<PlayStatus | ReplayInfo["status"], string>> = {
  verified: "M4 12.5l5.5 5.5L20 6.5",
  cheated: "M6 6l12 12M18 6L6 18",
};

export function PlayStatusLabel({ status }: { status: PlayStatus | ReplayInfo["status"] }) {
  const t = useT();
  const icon = STATUS_ICONS[status];
  return (
    <span className={`status status-${status}`} title={t.song.replayStatusHelp[status]}>
      {icon && (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={icon} />
        </svg>
      )}
      {t.song.replayStatus[status]}
    </span>
  );
}

export function Unlisted() {
  const t = useT();
  return <span className="status">{t.profile.unlisted}</span>;
}

export function Timing({ timing }: { timing: number | null }) {
  const t = useT();
  if (timing === null) return <span className="meta">-</span>;
  return (
    <span className="timing" title={t.song.timingHelp}>
      {timing.toFixed(2)}%
    </span>
  );
}

// on phones a .plays-table row folds in two lines with its labels (styles/leaderboard.css)
export function PlayCells({ play }: { play: Play }) {
  const t = useT();
  return (
    <>
      <Place rank={play.rank} />
      <td className="play-player">
        <PlayerTag player={play.player} />
      </td>
      <td className="num record-score">
        <span className="score" title={play.mods ? score7(play.score) : undefined}>
          {score7(play.total)}
          <Modifiers mods={play.mods} />
        </span>
      </td>
      <td className="num play-detail" data-label={t.song.acc}>
        {play.accuracy.toFixed(2)}%
      </td>
      <td className="num" data-label={t.song.timing}>
        <Timing timing={play.timing} />
      </td>
      <td className="play-rank">
        <Rank score={play.score} fc={play.fc} />
      </td>
      <td className="meta">
        <PlayStatusLabel status={play.status} />
      </td>
    </>
  );
}

export function PlaysTable({ plays }: { plays: Play[] }) {
  const t = useT();
  const format = useFormat();
  return (
    <div className="chart-stats-scroll">
      <table className="song-diff-table plays-table">
        <PlayHeadings after={[t.song.played, ""]} />
        <tbody>
          {plays.map((play) => (
            <tr key={play.id}>
              <PlayCells play={play} />
              <td className="meta">{play.date ? format.date(play.date) : "-"}</td>
              <td className="play-watch">
                {play.replay && (
                  <Link to="/replays/$id" params={{ id: play.replay }} className="link-button">
                    {t.song.watch}
                  </Link>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PlaysFrom() {
  const t = useT();
  return (
    <p className="ppp-cta">
      {t.ppp.leaderboardCta}{" "}
      <Link to="/phigrospp" className="text-link">
        {t.ppp.leaderboardJoin}
      </Link>
    </p>
  );
}

export function PlayHeadings({ before = [], after = [] }: { before?: string[]; after?: string[] }) {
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
    <thead>
      <tr>
        {names.map((name) => (
          <th key={name} scope="col" title={name === t.song.timing ? t.song.timingHelp : undefined}>
            {name}
          </th>
        ))}
      </tr>
    </thead>
  );
}

// the best play on each level of a song, `tops` holding the levels with a leaderboard and `link` linking one to it
export function TopPlays({
  tops,
  link,
}: {
  tops: { level: string; plays: Play[] }[];
  link: (level: string, children: ReactNode, className?: string) => ReactNode;
}) {
  const t = useT();
  // a song nobody played yet says so, with the way to be its first
  if (!tops.some(({ plays }) => plays.length))
    return (
      <section className="panel">
        <h2 className="panel-title">{t.tabs.leaderboard}</h2>
        <p className="meta">{t.song.noPlays}</p>
        <PlaysFrom />
      </section>
    );
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">{t.song.topPlays}</h2>
      </div>
      <p className="meta">
        {t.song.fullLeaderboards}{" "}
        {tops.map(({ level }, index) => (
          <span key={level}>
            {index > 0 && " · "}
            {link(level, level, "text-link")}
          </span>
        ))}
      </p>
      <PlaysFrom />
      <div className="chart-stats-scroll">
        <table className="song-diff-table">
          <PlayHeadings before={[t.song.difficulty]} />
          <tbody>
            {tops.flatMap(({ level, plays }) =>
              plays.map((play) => (
                <tr key={play.id + level}>
                  <td>{link(level, <Difficulty level={level} />)}</td>
                  <PlayCells play={play} />
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </section>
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
  return (
    <nav
      className="plays-pager"
      aria-label={t.song.pageOf(format.number(page), format.number(pages))}
    >
      {page > 1 ? (
        <Link
          to="."
          search={(search) => ({ ...search, [name]: page - 1 })}
          hash={hash}
          className="link-button"
        >
          {t.song.previous}
        </Link>
      ) : (
        <span />
      )}
      <span className="meta">{t.song.pageOf(format.number(page), format.number(pages))}</span>
      {page < pages ? (
        <Link
          to="."
          search={(search) => ({ ...search, [name]: page + 1 })}
          hash={hash}
          className="link-button"
        >
          {t.song.next}
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

export const RankingSearch = v.object({
  page: v.fallback(
    v.optional(
      v.pipe(v.unknown(), v.transform(Number), v.finite(), v.minValue(1), v.transform(Math.floor)),
    ),
    undefined,
  ),
  verified: v.fallback(v.optional(v.boolean()), undefined),
  mods: v.fallback(v.optional(v.boolean()), undefined),
});

export function ScopeSwitch({ board, boards = [0, 1] }: { board: Board; boards?: Board[] }) {
  const t = useT();
  const labels = [t.common.all, t.song.replayStatus.verified, t.song.modifiers];
  return (
    <Group label={t.song.status}>
      {boards.map((option) => (
        <Link
          key={option}
          to="."
          resetScroll={false}
          search={(search) => ({
            ...search,
            verified: option === 1 || undefined,
            mods: option === 2 || undefined,
            page: undefined,
          })}
          className="seg-option"
          // the router would also mark "All" as the current page on the other boards, whose search holds more
          activeOptions={{ exact: true }}
          aria-current={board === option || undefined}
        >
          {labels[option]}
        </Link>
      ))}
    </Group>
  );
}
