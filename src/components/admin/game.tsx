import { Link } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import type { Asked } from "../../admin";
import { catalogSong } from "../../catalog";
import { gameFile } from "../../game";
import { MODS } from "../../modifiers";
import { Columns, Parts, Ring, Shares, Trend } from "../plots";
import {
  ago,
  Choice,
  type Column,
  chartName,
  DAYS,
  dated,
  Failed,
  halves,
  Panel,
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

/** The levels in the game's own colours, and what judging a replay found in the site's. */
const LEVELS: Record<string, string> = {
  EZ: "var(--ez)",
  HD: "var(--hd)",
  IN: "var(--in)",
  AT: "var(--at-seen)",
};
export const STATUSES: Record<string, string> = {
  verified: "var(--good)",
  unverified: "var(--bad)",
  pending: "rgb(255 255 255 / 0.4)",
};
// the levels as the game orders them, any other after
const order = (level: string) => (Object.keys(LEVELS).indexOf(level) + 5) % 5;
const RESULT = ["score", "maxcombo", "perfect", "good", "bad", "miss", "early", "late"];

type Replay = Asked["replays"][number];

/**
 * Why a replay isn't verified: what the game recorded that its touches don't give when judged again, each as
 * recorded then as judged. With the same result on both sides, it broke its modifiers' rules or ran at another speed.
 */
export function why({ result, mods }: Pick<Replay, "result" | "mods">) {
  if (!result) return "";
  const { recorded, replayed } = result as Record<string, Record<string, number>>;
  const moved = RESULT.filter((field) => recorded![field] !== replayed![field]);
  if (moved.length)
    return moved.map((field) => `${field} ${recorded![field]} → ${replayed![field]}`).join(", ");
  return mods ? "Same result, against its modifiers’ rules or speed" : "Same result";
}

/** The columns of a list of replays: when, whose, of what, and how it was judged. */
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
    show: (replay) => (
      <span className="admin-judged">
        <i style={{ background: STATUSES[replay.status] }} />
        {replay.status}
      </span>
    ),
  },
  {
    name: "What differs",
    of: why,
    show: (replay) => (
      <span className="admin-cut" title={why(replay)}>
        {why(replay)}
      </span>
    ),
  },
  {
    name: "",
    of: (replay) => replay.sha256,
    show: (replay) => (
      <Link to="/admin" search={{ tab: "tools", replay: replay.sha256 }}>
        Look up
      </Link>
    ),
  },
];

/** What was played against the days before, how, on which charts, and the replays that didn't pass. */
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
      <div className="admin-filters">
        <Choice options={DAYS} chosen={days} name="days" label="Days" />
      </div>
      <Tiles>
        <Tile
          label="Songs played"
          value={plays.now}
          change={[plays.now, plays.was]}
          better="more"
          trend={plays.trend}
        />
        <Tile
          label="Hours played"
          value={Math.round(hours.now)}
          change={[hours.now, hours.was]}
          better="more"
          trend={hours.trend}
        />
        <Tile
          label="Notes hit"
          value={notes.now}
          change={[notes.now, notes.was]}
          better="more"
          trend={notes.trend}
        />
        <Tile
          label="Average accuracy"
          value={`${(accuracy.now / Math.max(1, plays.now)).toFixed(2)}%`}
        />
        <Tile
          label="Replays sent"
          value={sent.now}
          change={[sent.now, sent.was]}
          better="more"
          trend={sent.trend}
        />
        <Tile label="Replays verified" value={percent(verified.now, sent.now)} />
        <Tile label="Matches" value={matches.now} change={[matches.now, matches.was]} />
        <Tile label="Players a match" value={(seats.now / Math.max(1, matches.now)).toFixed(1)} />
      </Tiles>
      <div className="admin-cols">
        <Panel title="Songs Played a Day">
          <Trend
            series={[
              { name: "Songs played", values: plays.trend },
              { name: "Players", values: shown.map((day) => day.players) },
            ]}
            at={at}
            label={`Songs played and players a day over ${days} days`}
          />
        </Panel>
        <Panel title="Replays Sent a Day">
          <Trend
            series={[
              { name: "Sent", values: sent.trend },
              {
                name: "Not verified",
                values: sent.trend.map((n, index) => n - verified.trend[index]!),
                ink: "var(--bad)",
              },
            ]}
            at={at}
            label={`Replays sent and those not verified a day over ${days} days`}
          />
        </Panel>
      </div>
      <div className="admin-cols">
        <Panel title="Levels">
          <Ring
            parts={data.levels
              .map((row) => ({ name: row.name, value: row.n, ink: LEVELS[row.name] }))
              .sort((a, b) => order(a.name) - order(b.name))}
            label="Songs played by level"
            unit="songs"
          />
        </Panel>
        <Panel title="Game Versions of Replays">
          <Ring
            parts={data.games
              .map((row) => ({ name: row.name, value: row.n }))
              .sort((a, b) => Number(b.name) - Number(a.name))}
            label="Replays sent by game version"
            unit="replays"
          />
        </Panel>
        <Panel title="Replays">
          <Parts
            parts={data.statuses.map((row) => ({
              name: row.name,
              value: row.n,
              ink: STATUSES[row.name],
            }))}
            label="Replays by how they were judged"
          />
        </Panel>
      </div>
      <div className="admin-cols">
        <Panel title="Accuracy">
          <Columns
            series={[{ name: "songs", values: data.accuracy.map((row) => row.n) }]}
            at={(index) => {
              const { accuracy: percent } = data.accuracy[index]!;
              return percent < 90 ? "<90" : `${percent}`;
            }}
            label="Songs played by their accuracy in percent"
            names
          />
        </Panel>
        <Panel title="Modifiers">
          <Shares
            whole={plays.now}
            rows={MODS.map(([bit, , name]): [string, number] => [name, modded(bit)]).sort(
              (a, b) => b[1] - a[1],
            )}
          />
          <p className="meta">
            {percent(plain, plays.now)} of the songs were played without any,{" "}
            {plain.toLocaleString("en")} of them.
          </p>
        </Panel>
      </div>
      <Panel title="Most Played Charts">
        <ol className="admin-charts">
          {data.charts.map((chart) => (
            <li key={chart.song + chart.level}>
              <Link to="/charts/$id" params={{ id: chart.song }}>
                <img src={gameFile(`/covers/${chart.song}.thumb.avif`)} alt="" loading="lazy" />
                <span>{catalogSong(chart.song)?.title ?? chart.song}</span>
              </Link>
              <span className={`difficulty level-${chart.level.toLowerCase()}`}>{chart.level}</span>
              <i style={{ "--share": chart.plays / most } as CSSProperties} />
              <b>{chart.plays.toLocaleString("en")}</b>
              <small>{chart.players.toLocaleString("en")} players</small>
            </li>
          ))}
        </ol>
      </Panel>
      <Panel title="Last Unverified Replays">
        <Failed error={unverified.error} />
        <Table
          columns={REPLAYS.filter(({ name }) => name !== "Judged")}
          rows={unverified.data ?? []}
          first={20}
          empty="No replay is unverified."
        />
      </Panel>
    </>
  );
}
