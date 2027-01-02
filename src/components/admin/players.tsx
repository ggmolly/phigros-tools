import { Input } from "judgeline";
import { useState } from "react";
import type { Asked } from "../../admin";
import { topics } from "../../topics";
import { Columns, Steps, Trend } from "../plots";
import { Note, RoleTags, Section } from "../primitives";
import {
  ago,
  Beside,
  Chip,
  Choice,
  chartName,
  DAYS,
  dated,
  Failed,
  Filters,
  halves,
  Listing,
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

const doing = (player: Listed) => (player.playing ? 3 : player.room ? 2 : player.online ? 1 : 0);

export function PlayersTab() {
  const { days = 30 } = route.useSearch();
  const { data, error } = useAdmin("players", `days=${days}`, [topics.adminGauges]);
  const [typed, setTyped] = useState("");
  if (!data) return <Failed error={error} />;
  const { totals, after, marks } = data;
  const made = halves(data.made, (day) => day.n);
  const active = halves(data.active, (day) => day.n);
  const shown = data.made.slice(data.made.length / 2);
  // registered count at the end of each day shown
  const before = totals.before + made.was;
  const registered = made.trend.map(
    (_, at) => before + made.trend.slice(0, at + 1).reduce((sum, n) => sum + n, 0),
  );
  // one bin per 0.5 RKS up to the highest, empty bins included
  const bins = Array.from({ length: Math.floor((marks.top ?? 0) * 2) + 1 }, (_, at) => {
    const found = data.rks.find((row) => row.rks === at / 2);
    return {
      rks: at / 2,
      recent: found?.recent ?? 0,
      rest: (found?.n ?? 0) - (found?.recent ?? 0),
    };
  });
  // seen days were only recorded from some date on, so periods are compared by their daily average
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
      <Filters>
        <Choice options={DAYS} chosen={days} name="days" label="Days" />
      </Filters>
      <Tiles>
        <Tile
          label="Registered"
          value={totals.registered}
          change={[totals.registered, before]}
          better="more"
          trend={registered}
        />
        <Tile label="Profiles made" of={made} better="more" />
        <Tile
          label="Players a day"
          value={(active.now / days).toFixed(1)}
          of={active}
          better="more"
        />
        <Tile label="Seen in a day" value={totals.day} better="more" {...seen("in_day")} />
        <Tile label="Seen in a week" value={totals.week} better="more" {...seen("in_week")} />
        <Tile label="Seen in a month" value={totals.month} better="more" {...seen("in_month")} />
        <Tile label="Devices signed in" value={totals.devices} />
        <Tile label="Friendships" value={totals.friendships} />
      </Tiles>
      <Beside>
        <Section title="Registered Players">
          <Trend
            series={[{ name: "registered", values: registered }]}
            at={(index) => dated(shown[index]!.day)}
            label={`Registered players over ${days} days`}
          />
        </Section>
        <Section title="Players a Day">
          <Trend
            series={[
              { name: "Played", values: active.trend },
              { name: "Made a profile", values: made.trend },
            ]}
            at={(index) => dated(shown[index]!.day)}
            label={`Players who played and profiles made a day over ${days} days`}
          />
        </Section>
      </Beside>
      <Beside>
        <Section title="After Making a Profile">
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
          <Note className="mt-3.5">
            {after.kept} of the {after.old} made a week ago or more still played a week after they
            were made.
          </Note>
        </Section>
        <Section title="Players by RKS">
          <Columns
            series={[
              { name: "Seen this week", values: bins.map((bin) => bin.recent) },
              {
                name: "Not seen this week",
                values: bins.map((bin) => bin.rest),
                ink: "plate-line",
              },
            ]}
            at={(index) => `RKS ${bins[index]!.rks.toFixed(1)}`}
            label="How many players have each half of an RKS"
          />
          {marks.marks && (
            <div className="mt-4">
              <Tiles>
                <Tile label="Half are under" value={marks.marks[0]!.toFixed(2)} />
                <Tile label="A tenth are over" value={marks.marks[1]!.toFixed(2)} />
                <Tile label="One in 100 is over" value={marks.marks[2]!.toFixed(2)} />
                <Tile label="Highest" value={marks.top!.toFixed(2)} />
              </Tiles>
            </div>
          )}
        </Section>
      </Beside>
      <Section
        title="Players"
        note={
          <>
            {data.list.filter((player) => player.online).length} online
            {totals.unlisted > 0 && `, ${totals.unlisted} unlisted`}
            {totals.shadowed > 0 && `, ${totals.shadowed} shadow banned`}
            {totals.banned > 0 && `, ${totals.banned} banned`}
            {totals.asked > 0 && `, ${totals.asked} friend requests waiting`}
          </>
        }
        end={
          <Input
            className="w-48 max-sm:w-full"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            aria-label="Only the players whose name or id has this"
            placeholder="Name or id"
          />
        }
      >
        <Table
          label="Players"
          rows={listed}
          empty="No player has this in their name or id."
          columns={[
            {
              name: "Player",
              of: (player) => tag(player).toLowerCase(),
              show: (player) => (
                <>
                  <Player id={player.id}>{tag(player)}</Player> <RoleTags roles={player.roles} />{" "}
                  <Listing of={player} />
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
      </Section>
    </>
  );
}
