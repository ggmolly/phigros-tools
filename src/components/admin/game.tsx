import { Link } from "@tanstack/react-router";
import { Cover, cx } from "judgeline";
import type { Asked } from "../../admin";
import { catalogSong } from "../../catalog";
import { MODS } from "../../coo";
import { gameFile } from "../../game";
import { ToText } from "../links";
import { BAD, Columns, Fill, GOOD, Parts, Ring, Shares, Trend } from "../plots";
import { Difficulty, Note, Section } from "../primitives";
import {
  ago,
  Beside,
  Choice,
  type Column,
  Cut,
  chartName,
  DAYS,
  dated,
  Failed,
  Filters,
  halves,
  Player,
  percent,
  route,
  Table,
  Tile,
  Tiles,
  tag,
  useAdmin,
  when,
} from "./shared";

const LEVELS: Record<string, string> = {
  EZ: "plate-ez",
  HD: "plate-hd",
  IN: "plate-in",
  AT: "plate-at",
};
export const STATUSES: Record<string, string> = {
  verified: GOOD,
  unverified: BAD,
  cheated: "plate-banned",
  pending: "plate-dim",
};
// levels in game order, unknown ones (-1) sort last
const order = (level: string) => (Object.keys(LEVELS).indexOf(level) + 5) % 5;
const RESULT = ["score", "maxcombo", "perfect", "good", "bad", "miss", "early", "late", "accuracy"];

type Replay = Asked["replays"][number];

// lists what the game recorded that judging the touches again doesn't give, as recorded then judged
// with equal results, the rule the replay broke (replays judged before it was kept only had modifiers' rules)
export function why({ result, mods }: { result: object | null; mods: number }) {
  if (!result) return "";
  // a fan chart's site didn't have the chart played
  if ("reason" in result) return String(result.reason);
  const { recorded, replayed, broken } = result as {
    recorded: Record<string, number>;
    replayed: Record<string, number>;
    broken?: string;
  };
  const moved = RESULT.filter((field) => recorded[field] !== replayed[field]);
  if (moved.length)
    return moved.map((field) => `${field} ${recorded[field]} → ${replayed[field]}`).join(", ");
  if (broken) return `Same result, ${broken}`;
  return mods ? "Same result, against its modifiers’ rules or speed" : "Same result";
}

export function Judged({ status }: { status: string }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 before:size-2 before:rounded-full before:bg-(--plate)",
        STATUSES[status],
      )}
    >
      {status}
    </span>
  );
}

export const REPLAYS: Column<Replay>[] = [
  {
    name: "Sent",
    of: (replay) => replay.created,
    show: (replay) => <span title={when(replay.created)}>{ago(replay.created)}</span>,
  },
  {
    name: "Player",
    of: (replay) => tag(replay).toLowerCase(),
    show: (replay) => <Player id={replay.player}>{tag(replay)}</Player>,
  },
  { name: "Chart", of: (replay) => chartName(replay.song, replay.level) },
  { name: "Score", of: (replay) => replay.score },
  { name: "Game", of: (replay) => replay.game, show: (replay) => String(replay.game) },
  {
    name: "Judged",
    of: (replay) => replay.status,
    show: (replay) => <Judged status={replay.status} />,
  },
  {
    name: "What differs",
    of: why,
    show: (replay) => <Cut>{why(replay)}</Cut>,
  },
  {
    name: "",
    of: (replay) => replay.sha256,
    show: (replay) => (
      <ToText to="/admin" search={{ tab: "tools", replay: replay.sha256 }}>
        Look up
      </ToText>
    ),
  },
];

export function GameTab() {
  const { days = 30 } = route.useSearch();
  const { data, error } = useAdmin("game", `days=${days}`);
  const unverified = useAdmin("replays", "status=unverified");
  if (!data) return <Failed error={error} />;
  const shown = data.days.slice(data.days.length / 2);
  const at = (index: number) => dated(shown[index]!.day);
  const plays = halves(data.days, (day) => day.plays);
  const hours = halves(data.days, (day) => day.hours);
  const notes = halves(data.days, (day) => day.notes);
  const accuracy = halves(data.days, (day) => day.accuracy);
  const sent = halves(data.replays, (day) => day.n);
  const verified = halves(data.replays, (day) => day.verified);
  const matches = halves(data.matches, (day) => day.n);
  const seats = halves(data.matches, (day) => day.seats);
  const modded = (bit: number) =>
    data.mods.reduce((sum, row) => sum + (Number(row.name) & bit ? row.n : 0), 0);
  const plain = data.mods.find((row) => row.name === "0")?.n ?? 0;
  const most = Math.max(1, ...data.charts.map((chart) => chart.plays));
  return (
    <>
      <Filters>
        <Choice options={DAYS} chosen={days} name="days" label="Days" />
      </Filters>
      <Tiles>
        <Tile label="Songs played" of={plays} better="more" />
        <Tile label="Hours played" value={Math.round(hours.now)} of={hours} better="more" />
        <Tile label="Notes hit" of={notes} better="more" />
        <Tile
          label="Average accuracy"
          value={`${(accuracy.now / Math.max(1, plays.now)).toFixed(2)}%`}
        />
        <Tile label="Replays sent" of={sent} better="more" />
        <Tile label="Replays verified" value={percent(verified.now, sent.now)} />
        <Tile label="Matches" value={matches.now} change={[matches.now, matches.was]} />
        <Tile label="Players a match" value={(seats.now / Math.max(1, matches.now)).toFixed(1)} />
      </Tiles>
      <Beside>
        <Section title="Songs Played a Day">
          <Trend
            series={[
              { name: "Songs played", values: plays.trend },
              { name: "Players", values: shown.map((day) => day.players) },
            ]}
            at={at}
            label={`Songs played and players a day over ${days} days`}
          />
        </Section>
        <Section title="Replays Sent a Day">
          <Trend
            series={[
              { name: "Sent", values: sent.trend },
              {
                name: "Not verified",
                values: sent.trend.map((n, index) => n - verified.trend[index]!),
                ink: BAD,
              },
            ]}
            at={at}
            label={`Replays sent and those not verified a day over ${days} days`}
          />
        </Section>
      </Beside>
      <Beside>
        <Section title="Levels">
          <Ring
            parts={data.levels
              .map((row) => ({ name: row.name, value: row.n, ink: LEVELS[row.name] }))
              .sort((a, b) => order(a.name) - order(b.name))}
            label="Songs played by level"
            unit="songs"
          />
        </Section>
        <Section title="Game Versions of Replays">
          <Ring
            parts={data.games
              .map((row) => ({ name: row.name, value: row.n }))
              .sort((a, b) => Number(b.name) - Number(a.name))}
            label="Replays sent by game version"
            unit="replays"
          />
        </Section>
        <Section title="Replays">
          <Parts
            parts={data.statuses.map((row) => ({
              name: row.name,
              value: row.n,
              ink: STATUSES[row.name],
            }))}
            label="Replays by how they were judged"
          />
        </Section>
      </Beside>
      <Beside>
        <Section title="Accuracy">
          <Columns
            series={[{ name: "songs", values: data.accuracy.map((row) => row.n) }]}
            at={(index) => {
              const { accuracy: percent } = data.accuracy[index]!;
              return percent < 90 ? "<90" : `${percent}`;
            }}
            label="Songs played by their accuracy in percent"
            names
          />
        </Section>
        <Section title="Modifiers">
          <Shares
            whole={plays.now}
            rows={MODS.map(([bit, , name]): [string, number] => [name, modded(bit)]).sort(
              (a, b) => b[1] - a[1],
            )}
          />
          <Note className="mt-3.5">
            {percent(plain, plays.now)} of the songs were played without any,{" "}
            {plain.toLocaleString("en")} of them.
          </Note>
        </Section>
      </Beside>
      <Section title="Most Played Charts">
        <ol className="grid grid-cols-[minmax(0,1fr)_max-content_max-content] items-center gap-x-4 gap-y-1.5 md:grid-cols-[minmax(0,24rem)_max-content_minmax(3rem,1fr)_max-content_max-content]">
          {data.charts.map((chart) => (
            <li key={chart.song + chart.level} className="contents">
              <Link
                to="/charts/$id"
                params={{ id: chart.song }}
                className="flex min-w-0 items-center gap-3 hover:text-glow"
              >
                <Cover className="h-8 w-14">
                  <img src={gameFile(`/covers/${chart.song}.thumb.avif`)} alt="" loading="lazy" />
                </Cover>
                <span className="truncate">{catalogSong(chart.song)?.title ?? chart.song}</span>
              </Link>
              <Difficulty level={chart.level} />
              <Fill value={chart.plays} high={most} className="max-md:hidden" />
              <b className="text-end font-normal">{chart.plays.toLocaleString("en")}</b>
              <small className="text-dim text-sm max-md:hidden">
                {chart.players.toLocaleString("en")} players
              </small>
            </li>
          ))}
        </ol>
      </Section>
      <Section title="Last Unverified Replays">
        <Failed error={unverified.error} />
        <Table
          label="Last unverified replays"
          columns={REPLAYS.filter(({ name }) => name !== "Judged")}
          rows={unverified.data ?? []}
          first={20}
          empty="No replay is unverified."
        />
      </Section>
    </>
  );
}
