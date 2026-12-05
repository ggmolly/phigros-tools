import { Link } from "@tanstack/react-router";
import type { Asked } from "../../admin";
import { Parts, Shares, Trend } from "../plots";
import {
  Chip,
  Choice,
  chartName,
  clocked,
  Failed,
  Panel,
  Player,
  RANGES,
  route,
  STEP,
  size,
  sum,
  Table,
  Tile,
  Tiles,
  tag,
  timed,
  useAdmin,
  useLogs,
} from "./shared";

/** What the server holds in memory (gauges in server/admin.ts), in the order shown. */
const GAUGES = [
  ["online", "Players online"],
  ["games", "Games connected"],
  ["rooms", "Rooms open"],
  ["seated", "Players seated"],
  ["watching", "Browsers watching"],
  ["editors", "Editors paired"],
  ["topics", "Topics followed"],
  ["memory", "MB of memory"],
] as const;
const highest = (fields: readonly string[]) =>
  fields.map((field) => `max(${field}) ${field}`).join(", ");

/**
 * What the server holds right now, asked again every 5 seconds, over the line of each number through the time
 * picked (the server logs them every minute), who is online and in which room, and what it keeps on its disk with
 * how that grew.
 */
export function LiveTab({ first }: { first: Asked["state"] }) {
  const { range = "24h" } = route.useSearch();
  const { data = first, error } = useAdmin("state", "", 5000);
  const kept = useAdmin("storage");
  const past = useLogs(
    `_time:${range} _msg:=gauges | stats by (_time:${STEP[range]}) ${highest(GAUGES.map(([field]) => field))}`,
    5000,
    60_000,
  );
  const grown = useLogs(
    `_time:90d _msg:=kept | stats by (_time:1d) ${highest(["database", "free"])}`,
  );
  const points = timed(range, past.data);
  const over = (field: string) => points.map(({ row }) => Number(row?.[field] ?? 0));
  const at = (index: number) => clocked(range, points[index]!.time);
  const days = timed("90d", grown.data).filter(({ row }) => row);
  const disk = kept.data?.disk;
  const stored = kept.data && [
    { name: "Database", value: sum(kept.data.tables.map((table) => table.bytes)) },
    ...kept.data.folders.map(({ name, bytes }) => ({ name: name.split("/").pop()!, value: bytes })),
  ];
  return (
    <>
      <div className="admin-filters">
        <Choice options={RANGES} chosen={range} name="range" label="Time" />
        <p className="meta">
          Build {data.build}, up {(data.uptime / 3600).toFixed(1)} hours
        </p>
        {data.log.waiting + data.log.dropped > 0 && (
          <Chip kind="bad">
            {data.log.waiting} log lines waiting, {data.log.dropped} dropped
          </Chip>
        )}
        {(kept.data?.queues ?? []).map(({ name, waiting }) => (
          <Chip key={name} kind={waiting > 50 ? "bad" : waiting ? "" : "good"}>
            {waiting} waiting in {name}
          </Chip>
        ))}
        {kept.data && !kept.data.queues && <Chip kind="bad">The queue isn’t answering</Chip>}
      </div>
      <Failed error={error ?? past.error} />
      <Tiles>
        {GAUGES.map(([field, label]) => (
          <Tile key={field} label={label} value={data.gauges[field]} trend={over(field)} />
        ))}
      </Tiles>
      <div className="admin-cols">
        <Panel title="Players and Games">
          <Trend
            series={[
              { name: "Players online", values: over("online") },
              { name: "Games connected", values: over("games") },
            ]}
            at={at}
            label={`Players online and games connected over ${range}`}
          />
        </Panel>
        <Panel title="Rooms">
          <Trend
            series={[
              { name: "Players seated", values: over("seated") },
              { name: "Rooms open", values: over("rooms") },
              { name: "Browsers watching", values: over("watching") },
            ]}
            at={at}
            label={`Rooms open, players seated and browsers watching over ${range}`}
          />
        </Panel>
        <Panel title="Memory">
          <Trend
            series={[{ name: "MB", values: over("memory") }]}
            at={at}
            label={`The server’s memory over ${range}`}
          />
        </Panel>
      </div>
      <div className="admin-cols">
        <Panel title="Online" side={<span className="panel-count">those who show online</span>}>
          <Table
            rows={data.online}
            empty="No player shows online."
            columns={[
              {
                name: "Player",
                of: (player) => tag(player).toLowerCase(),
                show: (player) => <Player id={player.id}>{tag(player)}</Player>,
              },
              {
                name: "Plays",
                of: (player) =>
                  player.playing ? chartName(player.playing.song, player.playing.level) : "",
              },
              {
                name: "Room",
                of: (player) => player.room ?? "",
                show: (player) =>
                  player.room && (
                    <Link to="/rooms/$id" params={{ id: player.room }}>
                      {data.open.find((room) => room.id === player.room)?.name ?? "Locked"}
                    </Link>
                  ),
              },
            ]}
          />
        </Panel>
        <Panel title="Rooms Open">
          <Table
            rows={data.open}
            empty="No room is open."
            columns={[
              {
                name: "Room",
                of: (room) => room.name.toLowerCase(),
                show: (room) => (
                  <Link to="/rooms/$id" params={{ id: room.id }}>
                    {room.name}
                  </Link>
                ),
              },
              { name: "Players", of: (room) => room.players },
              {
                name: "Chart",
                of: (room) => (room.chart ? chartName(room.chart.song, room.chart.level) : ""),
              },
              {
                name: "",
                of: (room) => Number(room.playing) + Number(room.locked),
                show: (room) => (
                  <>
                    {room.playing && <Chip kind="good">Playing</Chip>}{" "}
                    {room.locked && <Chip>Locked</Chip>}
                  </>
                ),
              },
            ]}
          />
        </Panel>
      </div>
      <Tiles>
        <Tile label="Registered" value={data.players.all} />
        <Tile label="Seen in a day" value={data.players.day} />
        <Tile label="Seen in a week" value={data.players.week} />
        <Tile label="Matches kept" value={data.matches} />
        <Tile label="Replays verified" value={data.replays.verified ?? 0} />
        <Tile label="Replays pending" value={data.replays.pending ?? 0} />
      </Tiles>
      <Failed error={kept.error ?? grown.error} />
      {disk && stored && (
        <div className="admin-cols">
          <Panel
            title="Kept on the Disk"
            side={
              <span className="panel-count">
                {size(disk.free)} free of {size(disk.size)}
              </span>
            }
          >
            <Parts label="What the site keeps on the disk" parts={stored} unit={size} />
            {days.length > 1 && (
              <Trend
                series={[
                  { name: "in the database", values: days.map(({ row }) => Number(row!.database)) },
                ]}
                at={(index) => clocked("90d", days[index]!.time)}
                unit={size}
                label="The database’s size a day"
              />
            )}
          </Panel>
          <Panel title="Tables">
            <Shares
              rows={kept.data!.tables.map((table) => [
                table.name,
                table.bytes,
                `${size(table.bytes)}, about ${table.rows.toLocaleString("en")} rows`,
              ])}
            />
          </Panel>
        </div>
      )}
    </>
  );
}
