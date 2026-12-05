import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { catalogSong } from "../catalog";
import { gameFile } from "../game";
import { useFormat, useT } from "../i18n";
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
import { ChartLink, PlayStatusLabel, Timing } from "./plays";
import { Avatar, Difficulty, Rank, RoleTags, Stat, score7 } from "./primitives";

// a player's public page in parts: their own Overview shows them around what only their save has

/**
 * The player's card, laid out like the Overview's: who they are, their headline numbers beside the Cleared, Full
 * Combo and Phi bar, their intro, then the smaller numbers.
 */
export function Card({ profile }: { profile: PlayerProfile }) {
  const t = useT();
  const format = useFormat();
  const { stats } = profile;
  const details = [
    [t.profile.notesHit, format.number(stats.notes)],
    [t.profile.maxCombo, format.number(stats.maxcombo)],
    [t.profile.joined, format.date(profile.joined)],
    [t.profile.seen, format.date(profile.seen)],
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
      </div>
      <div className="hero-stats">
        <Stat
          label={t.profile.globalRank}
          value={profile.rank ? `#${format.number(profile.rank)}` : "-"}
        />
        <Stat
          label={t.profile.accuracy}
          value={stats.accuracy === null ? "-" : `${stats.accuracy.toFixed(2)}%`}
        />
        <Stat label={t.profile.playCount} value={stats.plays} />
      </div>
      <div className="stat-bar">
        <div className="stat-row">
          <Stat label={t.common.cleared} value={stats.cleared} className="profile-cleared" />
          <Stat label={t.menu.fullCombo} value={stats.fc} className="profile-fc" />
          <Stat label="Phi" value={stats.phi} className="profile-phi" />
        </div>
      </div>
      {profile.intro && <p className="hero-intro">{profile.intro}</p>}
      <dl className="profile-details">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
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
