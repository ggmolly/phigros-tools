import type { Asked } from "../../admin";
import { topics } from "../../topics";
import { ToText } from "../links";
import { Parts, Shares, Trend } from "../plots";
import { Note, RoleTags, Section } from "../primitives";
import {
  Beside,
  Chip,
  Choice,
  chartName,
  clocked,
  Failed,
  Filters,
  Player,
  perStep,
  RANGES,
  route,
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

// gauges of server/admin.ts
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

export function LiveTab({ first }: { first: Asked["state"] }) {
  const { range = "24h" } = route.useSearch();
  const { data = first, error } = useAdmin("state", "", [topics.adminState, topics.adminGauges]);
  const kept = useAdmin("storage");
  const past = useLogs(
    perStep(range, "_msg:=gauges", highest(GAUGES.map(([field]) => field))),
    5000,
    [topics.adminGauges],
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
      <Filters>
        <Choice options={RANGES} chosen={range} name="range" label="Time" />
        <Note>
          Build {data.build}, up {(data.uptime / 3600).toFixed(1)} hours
        </Note>
        {data.log.waiting + data.log.dropped > 0 && (
          <Chip kind="bad">
            {data.log.waiting} log lines waiting, {data.log.dropped} dropped
          </Chip>
        )}
        {(kept.data?.queues ?? []).map(({ name, waiting }) => (
          <Chip key={name} kind={waiting > 50 ? "bad" : waiting ? "plain" : "good"}>
            {waiting} waiting in {name}
          </Chip>
        ))}
        {kept.data && !kept.data.queues && <Chip kind="bad">The queue isn’t answering</Chip>}
      </Filters>
      <Failed error={error ?? past.error} />
      <Tiles>
        {GAUGES.map(([field, label]) => (
          <Tile key={field} label={label} value={data.gauges[field]} trend={over(field)} />
        ))}
      </Tiles>
      <Beside>
        <Section title="Players and Games">
          <Trend
            series={[
              { name: "Players online", values: over("online") },
              { name: "Games connected", values: over("games") },
            ]}
            at={at}
            label={`Players online and games connected over ${range}`}
          />
        </Section>
        <Section title="Rooms">
          <Trend
            series={[
              { name: "Players seated", values: over("seated") },
              { name: "Rooms open", values: over("rooms") },
              { name: "Browsers watching", values: over("watching") },
            ]}
            at={at}
            label={`Rooms open, players seated and browsers watching over ${range}`}
          />
        </Section>
        <Section title="Memory">
          <Trend
            series={[{ name: "MB", values: over("memory") }]}
            at={at}
            label={`The server’s memory over ${range}`}
          />
        </Section>
      </Beside>
      <Beside>
        <Section title="Online" note="those who show online">
          <Table
            label="Online"
            rows={data.online}
            empty="No player shows online."
            columns={[
              {
                name: "Player",
                of: (player) => tag(player).toLowerCase(),
                show: (player) => (
                  <>
                    <Player id={player.id}>{tag(player)}</Player> <RoleTags roles={player.roles} />
                  </>
                ),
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
                    <ToText to="/rooms/$id" params={{ id: player.room }}>
                      {data.open.find((room) => room.id === player.room)?.name ?? "Locked"}
                    </ToText>
                  ),
              },
            ]}
          />
        </Section>
        <Section title="Rooms Open">
          <Table
            label="Rooms open"
            rows={data.open}
            empty="No room is open."
            columns={[
              {
                name: "Room",
                of: (room) => room.name.toLowerCase(),
                show: (room) => (
                  <ToText to="/rooms/$id" params={{ id: room.id }}>
                    {room.name}
                  </ToText>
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
        </Section>
      </Beside>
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
        <Beside>
          <Section title="Kept on the Disk" note={`${size(disk.free)} free of ${size(disk.size)}`}>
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
          </Section>
          <Section title="Tables">
            <Shares
              rows={kept.data!.tables.map((table) => [
                table.name,
                table.bytes,
                `${size(table.bytes)}, about ${table.rows.toLocaleString("en")} rows`,
              ])}
            />
          </Section>
        </Beside>
      )}
    </>
  );
}
