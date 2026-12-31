import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  catalogChartTotals,
  catalogSong,
  catalogTotal,
  customBadge,
  customOfChart,
} from "../catalog";
import type { FanChart } from "../fancharts";
import { gameFile } from "../game";
import { useFormat, useT } from "../i18n";
import { POINTED, pointsAt } from "../metrics";
import { LEVELS } from "../modules";
import {
  type Activity,
  LIST_FIRST,
  LIST_MORE,
  type Page,
  type PlayedChart,
  type PlayerProfile,
  tagNumber,
} from "../plays";
import { permanent } from "../punishments";
import { Modifiers } from "./modifiers";
import { ChartLink, FanLink, PlayStatusLabel, Timing, Unlisted } from "./plays";
import {
  Avatar,
  challengeRank,
  DATE_TIME,
  Difficulty,
  dataAmount,
  Group,
  Rank,
  RoleTags,
  Stat,
  score7,
} from "./primitives";
import { RksTrend } from "./rks-history";

// parts of a player's public page, their own Overview also shows them around their save

function ChallengeBadge({ value }: { value: number }) {
  const t = useT();
  const challenge = challengeRank(value);
  if (!challenge) return null;
  const label = t.common.challengeMode(
    t.common.challenge[challenge.colour.toLowerCase() as Lowercase<typeof challenge.colour>],
    String(challenge.level),
  );
  return (
    <p className={`challenge-badge challenge-${challenge.colour.toLowerCase()}`} title={label}>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true">{challenge.level}</span>
    </p>
  );
}

const sum = (counts: { cleared: number; fc: number; phi: number }[]) =>
  counts.reduce((all, count) => ({
    cleared: all.cleared + count.cleared,
    fc: all.fc + count.fc,
    phi: all.phi + count.phi,
  }));

export function Card({
  profile,
  money,
  synced,
  children,
}: {
  profile: PlayerProfile;
  money?: readonly number[];
  synced?: string;
  children?: React.ReactNode;
}) {
  const t = useT();
  const format = useFormat();
  const { stats, progress } = profile;
  // undefined for every difficulty
  const [level, setLevel] = useState<number>();
  const count =
    level === undefined ? (progress ? sum(progress.levels) : stats) : progress!.levels[level]!;
  const total = level === undefined ? catalogTotal : catalogChartTotals[level]!;
  const data = money && dataAmount(money);
  const details = [
    [t.profile.notesHit, format.number(stats.notes)],
    [t.profile.maxCombo, format.number(stats.maxcombo)],
    [t.profile.joined, format.date(profile.joined)],
    synced
      ? [t.profile.synced, format.date(synced, DATE_TIME)]
      : [t.profile.seen, format.date(profile.seen)],
  ];
  const banner = catalogSong(profile.background);
  const ban = profile.punishment;
  return (
    <>
      {ban && (
        <p className="punished-banner" role="status">
          <span>
            <strong>
              {t.punishments.banned(permanent(ban) ? null : format.date(ban.expires))}
            </strong>{" "}
            {ban.message ? t.punishments.reason(ban.message) : t.punishments.noReason}
          </span>
          <Link to="/punishments" className="text-link">
            {t.punishments.title}
          </Link>
        </p>
      )}
      <section className={ban ? "hero profile-card punished" : "hero profile-card"}>
        {banner && (
          <img
            className="profile-banner"
            src={gameFile(`/covers/${banner.id}.avif`)}
            alt=""
            fetchPriority="high"
          />
        )}
        <div className="hero-id">
          <Avatar className="hero-avatar" name={profile.player.avatar} />
          <h1 className="hero-name">
            <span className="hero-name-text">
              {profile.player.name}
              <span className="profile-number">#{tagNumber(profile.player.number)}</span>
            </span>
          </h1>
          <p className="hero-rks">
            <RoleTags roles={profile.roles} />
            <span className="hero-rks-label">RKS</span>
            <span className="ranking-number">{profile.rks.toFixed(3)}</span>
          </p>
          {progress && <ChallengeBadge value={progress.challenge} />}
          <RksTrend history={profile.history} />
        </div>
        <div className="hero-stats">
          <Stat
            label={t.profile.globalRank}
            value={
              profile.unlisted ? (
                <Unlisted />
              ) : profile.rank ? (
                `#${format.number(profile.rank)}`
              ) : (
                "-"
              )
            }
          />
          <Stat
            label={t.leaderboard.points}
            value={profile.points ? Math.round(profile.points) : "-"}
            total={
              profile.unlisted || !profile.pointsRank
                ? undefined
                : ` #${format.number(profile.pointsRank)}`
            }
          />
          <Stat
            label={t.profile.accuracy}
            value={stats.accuracy === null ? "-" : `${stats.accuracy.toFixed(2)}%`}
          />
          <Stat label={t.profile.playCount} value={stats.plays} />
          {data && <Stat label={t.overview.data} value={data.value} total={data.unit} />}
        </div>
        <div className="stat-bar">
          {progress && (
            <Group label={t.overview.completionDifficulty} className="level-switch">
              {[undefined, 0, 1, 2, 3].map((index) => (
                <button
                  key={index ?? "all"}
                  type="button"
                  className="level-switch-option"
                  aria-pressed={level === index}
                  onClick={() => setLevel(index)}
                >
                  {index === undefined ? t.common.all : LEVELS[index]}
                </button>
              ))}
            </Group>
          )}
          <div className="stat-row">
            <Stat
              label={t.common.cleared}
              value={count.cleared}
              total={progress ? total : undefined}
              className="profile-cleared"
            />
            <Stat
              label={t.menu.fullCombo}
              value={count.fc}
              total={progress ? total : undefined}
              className="profile-fc"
            />
            <Stat
              label="Phi"
              value={count.phi}
              total={progress ? total : undefined}
              className="profile-phi"
            />
          </div>
        </div>
        {profile.intro && <p className="hero-intro">{profile.intro}</p>}
        <div className="profile-details">
          <dl>
            {details.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {children && <div className="profile-actions">{children}</div>}
        </div>
      </section>
    </>
  );
}

// a fan chart's plate, or its custom chapter's
function FanBadge({ chart }: { chart: FanChart }) {
  if (chart.site !== "phigrospp") return <Difficulty level="Fan" />;
  const song = customOfChart(chart.chart);
  return song ? <Difficulty level={customBadge(song)} /> : null;
}

export function ChartName({
  chart,
}: {
  chart: { song: string; level: string; mods?: number; fan?: FanChart };
}) {
  return (
    <span className="profile-chart">
      {chart.fan && <FanBadge chart={chart.fan} />}
      <Difficulty level={chart.level} />
      {chart.fan ? (
        <FanLink chart={chart.fan} />
      ) : (
        <ChartLink song={chart.song} level={chart.level} />
      )}
      <Modifiers mods={chart.mods ?? 0} />
    </span>
  );
}

export function Watch({ replay }: { replay: string | null }) {
  const t = useT();
  if (!replay) return <span />;
  return (
    <Link to="/replays/$id" params={{ id: replay }} className="link-button">
      {t.song.watch}
    </Link>
  );
}

function Result({ play }: { play: PlayedChart }) {
  return (
    <>
      <span className="num record-score" title={play.mods ? score7(play.score) : undefined}>
        {score7(play.total)}
      </span>
      <span className="num">{play.accuracy.toFixed(2)}%</span>
      <span className="num">
        <Timing timing={play.timing} />
      </span>
      <Rank score={play.score} fc={play.fc} />
    </>
  );
}

interface Pages<T> {
  shown: Page<T>;
  loading: boolean;
  more: () => void;
}

// a live update brings a new `first`: it goes before the pages opened after it, which stay
export function usePages<T>(
  first: Page<T>,
  load: (offset: number) => Promise<Page<T>>,
  keyOf: (item: T) => string,
): Pages<T> {
  const [shown, setShown] = useState(first);
  const [loading, setLoading] = useState(false);
  const [of, setOf] = useState(first);
  const join = (items: T[], next: Page<T>): Page<T> => {
    const known = new Set(items.map(keyOf));
    return {
      items: [...items, ...next.items.filter((item) => !known.has(keyOf(item)))],
      more: next.more,
    };
  };
  if (of !== first) {
    setOf(first);
    setShown(loading || shown.items.length > of.items.length ? join(first.items, shown) : first);
  }
  const more = () => {
    setLoading(true);
    void load(shown.items.length)
      .then((next) => setShown((now) => join(now.items, next)))
      .finally(() => setLoading(false));
  };
  return { shown, loading, more };
}

export function ShowMore({ pages }: { pages: Pages<unknown> }) {
  const t = useT();
  if (!pages.shown.more) return null;
  return (
    <button
      type="button"
      className="btn btn-ghost profile-more"
      disabled={pages.loading}
      onClick={pages.more}
    >
      {t.profile.showMore}
    </button>
  );
}

function List<T>({
  title,
  pages,
  className,
  head,
  row,
}: {
  title: string;
  pages: Pages<T>;
  className: string;
  head?: React.ReactNode;
  row: (item: T, place: number) => React.ReactNode;
}) {
  if (!pages.shown.items.length) return null;
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">{title}</h2>
        {head}
      </div>
      <ol className={`profile-list ${className}`}>{pages.shown.items.map(row)}</ol>
      <ShowMore pages={pages} />
    </section>
  );
}

export function TopPlays({ profile }: { profile: PlayerProfile }) {
  const t = useT();
  const [points, setPoints] = useState(false);
  const [count, setCount] = useState(LIST_FIRST);
  const plays = points ? profile.paid : profile.top;
  return (
    <List
      title={t.profile.topPlays}
      pages={{
        shown: { items: plays.slice(0, count), more: plays.length > count },
        loading: false,
        more: () => setCount(count + LIST_MORE),
      }}
      className="profile-top"
      head={
        <Group label={t.profile.topPlays}>
          {["RKS", t.leaderboard.points].map((label, option) => (
            <button
              key={label}
              type="button"
              className="seg-option"
              aria-pressed={points === (option === 1)}
              onClick={() => setPoints(option === 1)}
            >
              {label}
            </button>
          ))}
        </Group>
      }
      row={(play, place) => (
        <li
          key={`${play.fan?.board ?? play.song}:${play.level}:${play.status}`}
          className={(points ? place < POINTED : play.counted) ? undefined : "profile-uncounted"}
        >
          <ChartName chart={play} />
          <Result play={play} />
          <span className="num">
            {play.rks.toFixed(2)}
            {points
              ? place < POINTED && (
                  <span className="meta"> +{Math.round(pointsAt(play.rks, place))}</span>
                )
              : play.counted > 0 && (
                  <span className="meta"> +{((play.rks * play.counted) / 30).toFixed(3)}</span>
                )}
          </span>
          <span className="meta">
            <PlayStatusLabel status={play.status} />
          </span>
          <Watch replay={play.replay} />
        </li>
      )}
    />
  );
}

// the rest of a list the server pages, after what's shown
const fetchMore =
  <T,>(id: string, list: string) =>
  (offset: number): Promise<Page<T>> =>
    fetch(`/api/players/${encodeURIComponent(id)}/${list}?offset=${offset}`).then((response) =>
      response.json(),
    );

const keyOf = (play: PlayedChart | Activity) => `${play.date}:${play.song}:${play.level}`;

export function RecentActivity({ profile }: { profile: PlayerProfile }) {
  const t = useT();
  const format = useFormat();
  const load = fetchMore<Activity>(profile.player.id, "activity");
  return (
    <List
      title={t.profile.recentActivity}
      pages={usePages(profile.activity, load, keyOf)}
      className="profile-activity"
      row={(event) => (
        <li key={keyOf(event)}>
          <span>
            {t.profile.achieved(format.number(event.rank))} <ChartName chart={event} />
          </span>
          <span className="meta">{format.date(event.date)}</span>
        </li>
      )}
    />
  );
}

export function RecentPlays({ profile }: { profile: PlayerProfile }) {
  const t = useT();
  const format = useFormat();
  const load = fetchMore<PlayedChart>(profile.player.id, "recent");
  return (
    <List
      title={t.profile.recentPlays}
      pages={usePages(profile.recent, load, keyOf)}
      className="profile-recent"
      row={(play) => (
        <li key={keyOf(play)}>
          <ChartName chart={play} />
          <Result play={play} />
          <span className="meta">{play.date ? format.date(play.date) : "-"}</span>
          <Watch replay={play.replay} />
        </li>
      )}
    />
  );
}
