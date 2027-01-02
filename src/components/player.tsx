import {
  Button,
  Cover,
  cx,
  ListItem,
  Segment,
  Segments,
  Stat,
  StatLabel,
  Stats,
  StatValue,
  Tab,
  Tabs,
} from "judgeline";
import { type ReactNode, useState } from "react";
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
import { ToText } from "./links";
import { Modifiers } from "./modifiers";
import { ChartLink, FanLink, PlayStatusLabel, Timing, Unlisted } from "./plays";
import {
  Avatar,
  challengeRank,
  DATE_TIME,
  Difficulty,
  dataAmount,
  GLOW,
  Rank,
  RoleTags,
  Section,
  score7,
} from "./primitives";
import { RksTrend } from "./rks-history";

// parts of a player's public page, their own Overview also shows them around their save

const CHALLENGE_PLATES = {
  White: "plate-white text-ink",
  Green: "plate-ez",
  Blue: "plate-hd",
  Red: "plate-in",
  Gold: "plate-gold text-ink",
  Rainbow: "text-ink before:bg-[linear-gradient(100deg,#ff9a9a,#ffd36e,#8cf29a,#8fdcff,#c79bff)]",
};

function ChallengeBadge({ value }: { value: number }) {
  const t = useT();
  const challenge = challengeRank(value);
  if (!challenge) return null;
  const label = t.common.challengeMode(
    t.common.challenge[challenge.colour.toLowerCase() as Lowercase<typeof challenge.colour>],
    String(challenge.level),
  );
  return (
    <p
      className={`plate ms-1.5 grid h-10 min-w-14 shrink-0 animate-pop place-items-center px-3 text-3xl leading-none sm:ms-2.5 sm:h-15 sm:min-w-19 sm:px-4.5 sm:text-[2.5rem] ${CHALLENGE_PLATES[challenge.colour]}`}
      title={label}
    >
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

/** a number of the card, its name under it */
function Total({
  label,
  value,
  after,
  className,
  size = "text-3xl sm:text-4xl",
}: {
  label: string;
  value: ReactNode;
  after?: string;
  className?: string;
  size?: string;
}) {
  return (
    <Stat className="min-w-0 flex-none justify-end plate-clear px-0 text-start">
      <StatLabel className="text-dim text-sm">{label}</StatLabel>
      <StatValue>
        <span className={cx(size, className)}>{value}</span>
        {after && <span className="text-base sm:text-lg">{after}</span>}
      </StatValue>
    </Stat>
  );
}

export function Card({
  profile,
  money,
  synced,
  children,
}: {
  profile: PlayerProfile;
  money?: readonly number[];
  synced?: string;
  children?: ReactNode;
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
  const counts = [
    [t.common.cleared, count.cleared, "text-shadow-[0_0_0.625rem_rgb(255_255_255/0.45)]"],
    [t.menu.fullCombo, count.fc, GLOW.fc],
    ["Phi", count.phi, GLOW.phi],
  ] as const;
  const banner = catalogSong(profile.background);
  const ban = profile.punishment;
  return (
    <>
      {ban && (
        <p
          className="flex flex-wrap justify-between gap-x-4 gap-y-1 bg-banned px-4 py-2.5"
          role="status"
        >
          <span>
            <strong>
              {t.punishments.banned(permanent(ban) ? null : format.date(ban.expires))}
            </strong>{" "}
            {ban.message ? t.punishments.reason(ban.message) : t.punishments.noReason}
          </span>
          <ToText to="/punishments" className="text-white">
            {t.punishments.title}
          </ToText>
        </p>
      )}
      <Section className="relative isolate grid gap-6 overflow-hidden sm:gap-7 sm:py-7">
        {/* the illustration the player shows in Phigros */}
        {banner && (
          <img
            className={cx(
              "mask-b-from-30% absolute inset-0 -z-1 size-full object-cover brightness-40",
              !!ban && "grayscale",
            )}
            src={gameFile(`/covers/${banner.id}.avif`)}
            alt=""
            fetchPriority="high"
          />
        )}
        {/* as the game's profile: the avatar cut over the name, the RKS hanging off their lower right */}
        <div className="flex flex-wrap items-end gap-y-5 sm:pb-4">
          <div className="flex min-w-0 max-w-full items-end px-2 max-sm:w-full max-sm:flex-wrap max-sm:justify-end sm:px-3.5">
            <div className="flex min-w-0 max-sm:w-full">
              <Cover
                className={cx("z-1 -me-3 h-18 w-20 sm:-me-5 sm:h-28 sm:w-32", !!ban && "grayscale")}
              >
                <Avatar name={profile.player.avatar} />
              </Cover>
              <h1 className="plate flex min-w-0 items-center plate-black ps-8 pe-6 text-2xl max-sm:flex-1 max-sm:items-start max-sm:pt-1 sm:ps-12 sm:pe-22 sm:text-[2.75rem]">
                <span className="truncate leading-snug">
                  <span className={ban ? "line-through" : undefined}>{profile.player.name}</span>
                  <span className="ms-1.5 text-[0.55em] text-dim">
                    #{tagNumber(profile.player.number)}
                  </span>
                </span>
              </h1>
            </div>
            <div className="z-1 -mt-2 flex shrink-0 sm:-ms-16 sm:-mb-4">
              <p className="plate flex h-10 animate-pop items-baseline gap-2 plate-white px-5 pt-1 text-ink sm:h-15 sm:gap-3 sm:px-7.5">
                <span className="absolute start-6 bottom-full">
                  <RoleTags roles={profile.roles} />
                </span>
                <span className="font-medium text-sm sm:text-lg">RKS</span>
                <span className="text-3xl leading-none sm:text-5xl sm:leading-none">
                  {profile.rks.toFixed(3)}
                </span>
              </p>
              {progress && <ChallengeBadge value={progress.challenge} />}
            </div>
          </div>
          <RksTrend history={profile.history} />
        </div>
        <Stats className="gap-x-10 gap-y-3 px-2 max-sm:grid max-sm:grid-cols-2">
          <Total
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
          <Total
            label={t.leaderboard.points}
            value={profile.points ? format.number(Math.round(profile.points)) : "-"}
            after={
              profile.unlisted || !profile.pointsRank
                ? undefined
                : ` #${format.number(profile.pointsRank)}`
            }
          />
          <Total
            label={t.profile.accuracy}
            value={stats.accuracy === null ? "-" : `${stats.accuracy.toFixed(2)}%`}
          />
          <Total label={t.profile.playCount} value={format.number(stats.plays)} />
          {data && <Total label={t.overview.data} value={data.value} after={data.unit} />}
        </Stats>
        <div className="plate flex items-center plate-glass max-md:flex-col max-md:plate-clear md:mx-2">
          {progress && (
            <Tabs
              aria-label={t.overview.completionDifficulty}
              className="my-0 max-md:w-full max-md:px-0 md:plate-clear md:px-0"
            >
              {[undefined, 0, 1, 2, 3].map((index) => (
                <Tab
                  key={index ?? "all"}
                  aria-current={level === index}
                  className="min-w-15 px-3 text-xl current:text-2xl! max-md:min-w-0 max-md:flex-1 max-md:px-1 md:-my-2 md:min-h-20 md:current:min-w-24 md:current:text-[2.125rem]!"
                  onClick={() => setLevel(index)}
                >
                  {index === undefined ? t.common.all : LEVELS[index]}
                </Tab>
              ))}
            </Tabs>
          )}
          <dl className="grid w-full min-w-0 flex-1 grid-cols-3 max-md:bg-glass max-md:py-2.5">
            {counts.map(([label, value, glow]) => (
              <div key={label} className="flex min-w-0 flex-col-reverse py-1.5 text-center">
                <dt className="text-sm">{label}</dt>
                <dd className="leading-tight">
                  <span className={`text-3xl sm:text-4xl ${glow}`}>{format.number(value)}</span>
                  {/* three of them don't fit a phone's line */}
                  {progress && (
                    <span className="text-base max-sm:block sm:text-lg">
                      /{format.number(total)}
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        {profile.intro && (
          <p className="max-w-[70ch] whitespace-pre-line px-2 text-dim">{profile.intro}</p>
        )}
        <div className="flex flex-wrap items-end gap-x-10 gap-y-3 border-line border-t px-2 pt-4">
          <Stats className="gap-x-10 gap-y-2.5 max-sm:gap-x-7">
            {details.map(([label, value]) => (
              <Total key={label} label={label!} value={value} size="text-xl" />
            ))}
          </Stats>
          {children && (
            <div className="ms-auto flex flex-wrap items-center gap-x-5 gap-y-2">{children}</div>
          )}
        </div>
      </Section>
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
    <span className="inline-flex min-w-0 max-w-full items-center gap-2 *:[a]:min-w-0">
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
    <ToText to="/replays/$id" params={{ id: replay }}>
      {t.song.watch}
    </ToText>
  );
}

function Result({ play, className }: { play: PlayedChart; className?: string }) {
  return (
    <>
      <span className={cx("text-lg", className)} title={play.mods ? score7(play.score) : undefined}>
        {score7(play.total)}
      </span>
      <span className={className}>{play.accuracy.toFixed(2)}%</span>
      <span className={cx("hidden @4xl:block", className)}>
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
    <Button look="glass" className="mx-1 mt-3" disabled={pages.loading} onClick={pages.more}>
      {t.profile.showMore}
    </Button>
  );
}

// a row of a list: what it is, then its columns, or a line for each where there's no room for them
const ROW =
  "flex min-h-12 animate-slide-in flex-wrap items-center gap-x-2.5 gap-y-1 px-3 py-2 @xl:gap-x-3.5 @xl:px-4 *:first:basis-full *:last:ms-auto stagger";

function Plays<T>({
  title,
  pages,
  end,
  row,
}: {
  title: string;
  pages: Pages<T>;
  end?: ReactNode;
  row: (item: T, place: number) => ReactNode;
}) {
  if (!pages.shown.items.length) return null;
  return (
    <Section title={title} end={end}>
      {/* upright, as its rows can be hundreds */}
      <ol className="@container grid grid-cols-1 gap-1.5">{pages.shown.items.map(row)}</ol>
      <ShowMore pages={pages} />
    </Section>
  );
}

export function TopPlays({ profile }: { profile: PlayerProfile }) {
  const t = useT();
  const [points, setPoints] = useState(false);
  const [count, setCount] = useState(LIST_FIRST);
  const plays = points ? profile.paid : profile.top;
  return (
    <Plays
      title={t.profile.topPlays}
      pages={{
        shown: { items: plays.slice(0, count), more: plays.length > count },
        loading: false,
        more: () => setCount(count + LIST_MORE),
      }}
      end={
        <Segments aria-label={t.profile.topPlays}>
          {["RKS", t.leaderboard.points].map((label, option) => (
            <Segment
              key={label}
              checked={points === (option === 1)}
              onChange={() => setPoints(option === 1)}
            >
              {label}
            </Segment>
          ))}
        </Segments>
      }
      row={(play, place) => {
        const counted = points ? place < POINTED : play.counted > 0;
        const dim = counted ? undefined : "text-dim";
        return (
          <ListItem
            key={`${play.fan?.board ?? play.song}:${play.level}:${play.status}`}
            className={`${ROW} @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_5.2em_4.8em_1.5rem_6.8em_6em_4em] @4xl:grid-cols-[minmax(0,1fr)_5.2em_4.8em_4.8em_1.5rem_6.8em_6em_4em]`}
          >
            <ChartName chart={play} />
            <Result play={play} className={dim} />
            <span className={dim}>
              {play.rks.toFixed(2)}
              {counted && (
                <span className="text-dim">
                  {" +"}
                  {points
                    ? Math.round(pointsAt(play.rks, place))
                    : ((play.rks * play.counted) / 30).toFixed(3)}
                </span>
              )}
            </span>
            <span>
              <PlayStatusLabel status={play.status} />
            </span>
            <Watch replay={play.replay} />
          </ListItem>
        );
      }}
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
    <Plays
      title={t.profile.recentActivity}
      pages={usePages(profile.activity, load, keyOf)}
      row={(event) => (
        <ListItem
          key={keyOf(event)}
          className={`${ROW} @xl:grid @xl:grid-cols-[minmax(0,1fr)_auto]`}
        >
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            {t.profile.achieved(format.number(event.rank))} <ChartName chart={event} />
          </span>
          <span className="text-dim">{format.date(event.date)}</span>
        </ListItem>
      )}
    />
  );
}

export function RecentPlays({ profile }: { profile: PlayerProfile }) {
  const t = useT();
  const format = useFormat();
  const load = fetchMore<PlayedChart>(profile.player.id, "recent");
  return (
    <Plays
      title={t.profile.recentPlays}
      pages={usePages(profile.recent, load, keyOf)}
      row={(play) => (
        <ListItem
          key={keyOf(play)}
          className={`${ROW} @xl:grid @xl:grid-cols-[minmax(0,1fr)_5.2em_4.8em_1.5rem_6em_4em] @4xl:grid-cols-[minmax(0,1fr)_5.2em_4.8em_4.8em_1.5rem_calc(12.8em+0.875rem)_4em]`}
        >
          <ChartName chart={play} />
          <Result play={play} />
          <span className="text-dim">{play.date ? format.date(play.date) : "-"}</span>
          <Watch replay={play.replay} />
        </ListItem>
      )}
    />
  );
}
