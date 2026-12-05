import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { catalogChartTotals, catalogSong } from "../catalog";
import { gameFile } from "../game";
import { useFormat, useT } from "../i18n";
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
import { Modifiers } from "./modifiers";
import { ChartLink, PlayStatusLabel, Timing, Unlisted } from "./plays";
import {
  Avatar,
  challengeRank,
  DATE_TIME,
  Difficulty,
  dataAmount,
  Rank,
  RoleTags,
  Stat,
  score7,
} from "./primitives";
import { RksTrend } from "./rks-history";

// a player's public page in parts: their own Overview shows them around what only their save has

/** The Challenge Mode level in its tier's colour, the game's badge beside the RKS. */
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

/**
 * The player's card, laid out like the game's profile: who they are with their RKS and Challenge Mode rank, their
 * headline numbers beside the Cleared, Full Combo and Phi bar (of every difficulty or one, from their save), their
 * intro, then the smaller numbers. Its owner also sees their save's Data (`money`) and when it was `synced`.
 */
export function Card({
  profile,
  money,
  synced,
  children,
}: {
  profile: PlayerProfile;
  money?: readonly number[];
  synced?: string;
  /** Actions at the end of the details row. */
  children?: React.ReactNode;
}) {
  const t = useT();
  const format = useFormat();
  const { stats, progress } = profile;
  // undefined for every difficulty
  const [level, setLevel] = useState<number>();
  const count =
    level === undefined ? (progress ? sum(progress.levels) : stats) : progress!.levels[level]!;
  const total =
    level === undefined ? catalogChartTotals.reduce((a, b) => a + b) : catalogChartTotals[level]!;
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
  return (
    <section className="hero profile-card">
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
            profile.unlisted ? <Unlisted /> : profile.rank ? `#${format.number(profile.rank)}` : "-"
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
          // biome-ignore lint/a11y/useSemanticElements: a fieldset's default browser styling (border/padding) would need a reset; role="group" is valid ARIA for a button group.
          <div className="level-switch" role="group" aria-label={t.overview.completionDifficulty}>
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
          </div>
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
  );
}

/**
 * A song's title and difficulty, linking to the chart's ranking, then the modifiers it was played with: the score's
 * column is only as wide as a score.
 */
export function ChartName({ chart }: { chart: { song: string; level: string; mods?: number } }) {
  return (
    <span className="profile-chart">
      <Difficulty level={chart.level} />
      <ChartLink song={chart.song} level={chart.level} />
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

/** A played chart's score, accuracy, timing accuracy and grade, as cells of a list row. */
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

/** A paged list's first page, then more on each `more()` while there are, from the first again when `from` changes. */
export function usePages<T>(
  from: unknown,
  first: Page<T>,
  load: (offset: number) => Promise<Page<T>>,
) {
  const [shown, setShown] = useState(first);
  const [loading, setLoading] = useState(false);
  const [of, setOf] = useState(from);
  if (of !== from) {
    setOf(from);
    setShown(first);
  }
  const more = () => {
    setLoading(true);
    void load(shown.items.length)
      .then((next) => setShown({ items: [...shown.items, ...next.items], more: next.more }))
      .finally(() => setLoading(false));
  };
  return { shown, loading, more };
}

/** The "Show more" button of a paged list, while more follow. */
export function ShowMore({ pages }: { pages: ReturnType<typeof usePages> }) {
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

/** A panel listing the first page, and more on each "Show more" while there are. */
function List<T>({
  title,
  profile,
  first,
  load,
  className,
  row,
}: {
  title: string;
  profile: PlayerProfile;
  first: Page<T>;
  load: (offset: number) => Promise<Page<T>>;
  className: string;
  row: (item: T) => React.ReactNode;
}) {
  // a live update brings a new profile: start again from its first page
  const pages = usePages(profile, first, load);
  if (!pages.shown.items.length) return null;
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">{title}</h2>
      </div>
      <ol className={`profile-list ${className}`}>{pages.shown.items.map(row)}</ol>
      <ShowMore pages={pages} />
    </section>
  );
}

const slice = <T,>(items: T[], offset: number, limit: number): Page<T> => ({
  items: items.slice(offset, offset + limit),
  more: items.length > offset + limit,
});

/** The bests by chart RKS: the ones counting towards the player's RKS show what they add, the others are dimmed. */
export function TopPlays({ profile }: { profile: PlayerProfile }) {
  const t = useT();
  return (
    <List
      title={t.profile.topPlays}
      profile={profile}
      first={slice(profile.top, 0, LIST_FIRST)}
      load={async (offset) => slice(profile.top, offset, LIST_MORE)}
      className="profile-top"
      row={(play) => (
        <li
          key={`${play.song}:${play.level}:${play.status}`}
          className={play.counted ? undefined : "profile-uncounted"}
        >
          <ChartName chart={play} />
          <Result play={play} />
          <span className="num">
            {play.rks.toFixed(2)}
            {play.counted && <span className="meta"> +{(play.rks / 30).toFixed(3)}</span>}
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

/** The rank each new verified best took on its chart, most recent first. */
export function RecentActivity({ profile }: { profile: PlayerProfile }) {
  const t = useT();
  const format = useFormat();
  return (
    <List
      title={t.profile.recentActivity}
      profile={profile}
      first={profile.activity}
      load={fetchMore<Activity>(profile.player.id, "activity")}
      className="profile-activity"
      row={(event) => (
        <li key={`${event.date}:${event.song}:${event.level}`}>
          <span>
            {t.profile.achieved(format.number(event.rank))} <ChartName chart={event} />
          </span>
          <span className="meta">{format.date(event.date)}</span>
        </li>
      )}
    />
  );
}

/** The last songs the player finished, whatever their score. */
export function RecentPlays({ profile }: { profile: PlayerProfile }) {
  const t = useT();
  const format = useFormat();
  return (
    <List
      title={t.profile.recentPlays}
      profile={profile}
      first={profile.recent}
      load={fetchMore<PlayedChart>(profile.player.id, "recent")}
      className="profile-recent"
      row={(play) => (
        <li key={`${play.date}:${play.song}:${play.level}`}>
          <ChartName chart={play} />
          <Result play={play} />
          <span className="meta">{play.date ? format.date(play.date) : "-"}</span>
          <Watch replay={play.replay} />
        </li>
      )}
    />
  );
}
