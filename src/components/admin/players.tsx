import { useState } from "react";
import type { Asked } from "../../admin";
import { Columns, Steps, Trend } from "../plots";
import {
  ago,
  Chip,
  Choice,
  chartName,
  DAYS,
  dated,
  Failed,
  halves,
  Panel,
  Player,
  route,
  Table,
  Tile,
  Tiles,
  tag,
  useAdmin,
  when,
} from "./shared";

type Listed = Asked["players"]["list"][number];
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / (values.length || 1);

// what a player does right now, the busiest first when sorted
const doing = (player: Listed) => (player.playing ? 3 : player.room ? 2 : player.online ? 1 : 0);

/** Who registered and who plays against the days before, what new profiles go on to do, and every player to sort. */
export function PlayersTab() {
  const { days = 30 } = route.useSearch();
  const { data, error } = useAdmin("players", `days=${days}`, 60_000);
  const [typed, setTyped] = useState("");
  if (!data) return <Failed error={error} />;
  const { totals, after, marks } = data;
  const made = halves(data.made, (day) => day.n);
  const active = halves(data.active, (day) => day.n);
  const shown = data.made.slice(data.made.length / 2);
  // how many were registered at the end of each day shown
  const before = totals.before + made.was;
  const registered = made.trend.map(
    (_, at) => before + made.trend.slice(0, at + 1).reduce((sum, n) => sum + n, 0),
  );
  // every half of an RKS up to the highest, those no player has too
  const bins = Array.from({ length: Math.floor((marks.top ?? 0) * 2) + 1 }, (_, at) => {
    const found = data.rks.find((row) => row.rks === at / 2);
    return {
      rks: at / 2,
      recent: found?.recent ?? 0,
      rest: (found?.n ?? 0) - (found?.recent ?? 0),
    };
  });
  // the days seen were only kept from a day on: those of each period are compared by their average
  const since = shown[0]!.day;
  const seen = (field: "in_day" | "in_week" | "in_month") => {
    const now = data.seen.filter((row) => row.day >= since).map((row) => row[field]);
    const was = data.seen.filter((row) => row.day < since).map((row) => row[field]);
    return { change: [mean(now), mean(was)] as [number, number], trend: now };
  };
  const listed = data.list.filter((player) =>
    `${tag(player)} ${player.id}`.toLowerCase().includes(typed.trim().toLowerCase()),
  );
  return (
    <>
      <div className="admin-filters">
        <Choice options={DAYS} chosen={days} name="days" label="Days" />
      </div>
      <Tiles>
        <Tile
          label="Registered"
          value={totals.registered}
          change={[totals.registered, before]}
          better="more"
          trend={registered}
        />
        <Tile
          label="Profiles made"
          value={made.now}
          change={[made.now, made.was]}
          better="more"
          trend={made.trend}
        />
        <Tile
          label="Players a day"
          value={(active.now / days).toFixed(1)}
          change={[active.now, active.was]}
          better="more"
          trend={active.trend}
        />
        <Tile label="Seen in a day" value={totals.day} better="more" {...seen("in_day")} />
        <Tile label="Seen in a week" value={totals.week} better="more" {...seen("in_week")} />
        <Tile label="Seen in a month" value={totals.month} better="more" {...seen("in_month")} />
        <Tile label="Devices signed in" value={totals.devices} />
        <Tile label="Friendships" value={totals.friendships} />
      </Tiles>
      <div className="admin-cols">
        <Panel title="Registered Players">
          <Trend
            series={[{ name: "registered", values: registered }]}
            at={(index) => dated(shown[index]!.day)}
            label={`Registered players over ${days} days`}
          />
        </Panel>
        <Panel title="Players a Day">
          <Trend
            series={[
              { name: "Played", values: active.trend },
              { name: "Made a profile", values: made.trend },
            ]}
            at={(index) => dated(shown[index]!.day)}
            label={`Players who played and profiles made a day over ${days} days`}
          />
        </Panel>
      </div>
      <div className="admin-cols">
        <Panel title="After Making a Profile">
          <Steps
            unit={`profiles made in ${days} days`}
            steps={[
              { name: "Made a profile", value: after.made },
              { name: "Uploaded a save", value: after.saved },
              { name: "Signed in a device", value: after.joined },
              { name: "Played a song", value: after.played },
              { name: "Played on another day", value: after.again },
            ]}
          />
          <p className="meta">
            {after.kept} of the {after.old} made a week ago or more still played a week after they
            were made.
          </p>
        </Panel>
        <Panel title="Players by RKS">
          <Columns
            series={[
              { name: "Seen this week", values: bins.map((bin) => bin.recent) },
              {
                name: "Not seen this week",
                values: bins.map((bin) => bin.rest),
                ink: "rgb(255 255 255 / 0.28)",
              },
            ]}
            at={(index) => `RKS ${bins[index]!.rks.toFixed(1)}`}
            label="How many players have each half of an RKS"
          />
          {marks.marks && (
            <Tiles>
              <Tile label="Half are under" value={marks.marks[0]!.toFixed(2)} />
              <Tile label="A tenth are over" value={marks.marks[1]!.toFixed(2)} />
              <Tile label="One in 100 is over" value={marks.marks[2]!.toFixed(2)} />
              <Tile label="Highest" value={marks.top!.toFixed(2)} />
            </Tiles>
          )}
        </Panel>
      </div>
      <Panel
        title="Players"
        side={
          <>
            <span className="panel-count">
              {data.list.filter((player) => player.online).length} online
              {totals.unlisted > 0 && `, ${totals.unlisted} unlisted`}
              {totals.asked > 0 && `, ${totals.asked} friend requests waiting`}
            </span>
            <input
              className="field admin-narrow"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              aria-label="Only the players whose name or id has this"
              placeholder="Name or id"
            />
          </>
        }
      >
        <Table
          rows={listed}
          empty="No player has this in their name or id."
          columns={[
            {
              name: "Player",
              of: (player) => tag(player).toLowerCase(),
              show: (player) => (
                <>
                  <Player id={player.id}>{tag(player)}</Player>{" "}
                  {player.unlisted && <Chip>Unlisted</Chip>}
                </>
              ),
            },
            {
              name: "Now",
              of: doing,
              show: (player) =>
                player.playing ? (
                  <Chip kind="good">
                    Plays {chartName(player.playing.song, player.playing.level)}
                  </Chip>
                ) : player.room ? (
                  <Chip kind="good">In a room</Chip>
                ) : (
                  player.online && <Chip kind="good">Online</Chip>
                ),
            },
            { name: "RKS", of: (player) => player.rks, show: (player) => player.rks.toFixed(2) },
            {
              name: "Seen",
              of: (player) => player.seen,
              show: (player) => <span title={when(player.seen)}>{ago(player.seen)}</span>,
            },
            {
              name: "Made",
              of: (player) => player.created,
              show: (player) => <span title={when(player.created)}>{dated(player.created)}</span>,
            },
            { name: "Devices", of: (player) => player.devices },
            { name: "Plays", of: (player) => player.plays },
            { name: "Replays", of: (player) => player.replays },
          ]}
        />
      </Panel>
    </>
  );
}
