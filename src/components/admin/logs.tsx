import { Button, cx, FieldLabel, Setting, Switch } from "judgeline";
import { useState } from "react";
import { topics } from "../../topics";
import { ToText } from "../links";
import { BAD, Columns, WARN } from "../plots";
import { Note, Section } from "../primitives";
import {
  Acts,
  ASIDE,
  Ask,
  Choice,
  Common,
  clocked,
  Failed,
  Filters,
  type Line,
  Narrow,
  perStep,
  RANGES,
  route,
  Table,
  timed,
  useLogs,
  Written,
  when,
} from "./shared";

const SHORTCUTS = [
  ["Errors", "level:=error"],
  ["Warnings", "level:=warn"],
  ["Requests", "_msg:=http"],
  ["Failed requests", "_msg:=http status:>=500"],
  ["Slow requests", "_msg:=http ms:>1000"],
  ["Page errors", '_msg:="client.error"'],
  ["Game errors", '_msg:="game.error"'],
  ["Rooms", "_msg:room.*"],
  ["Friends", "_msg:friends.*"],
  ["Editor", "_msg:editor.*"],
  ["Replays", "_msg:replay.*"],
  ["Admins", "_msg:admin.*"],
] as const;
// fields shown on a closed line, the others show when it opens
const SHOWN = ["method", "route", "status", "ms", "code", "error", "message", "room", "song"];
const COUNTED = [
  ["level", "Level"],
  ["_msg", "Event"],
  ["proc", "Process"],
  ["route", "Route"],
  ["status", "Status"],
  ["client", "Client"],
  ["country", "Country"],
  ["player", "Player"],
  ["build", "Build"],
] as const;
const LEVELS = { info: "plate-dim", warn: WARN, error: BAD };
const TEXTS: Record<string, string> = { warn: "text-perfect", error: "text-red" };
const PAGE = 200;
// VictoriaLogs internal fields, useless to filter by
const OWN = ["_stream", "_stream_id"];

function Found({ line }: { line: Line }) {
  const time = Date.parse(line._time!);
  const around = [time - 30_000, time + 30_000].map((at) => new Date(at).toISOString());
  return (
    <details className="border-fill border-t open:pb-3">
      <summary className="flex flex-wrap gap-x-3.5 gap-y-0.5 py-1.5 wrap-anywhere hover:text-glow">
        <span className="text-dim text-sm">{when(line._time!)}</span>
        <b className={cx("font-normal", TEXTS[line.level!])}>{line._msg}</b>
        {line.player && <span>{line.player}</span>}
        {SHOWN.map((field) => line[field] && <span key={field}>{line[field]}</span>)}
      </summary>
      <Acts>
        {line.rid && (
          <ToText to="/admin" search={(search) => ({ ...search, q: `rid:=${line.rid}` })}>
            Its request
          </ToText>
        )}
        {line.player && (
          <ToText to="/admin" search={(search) => ({ ...search, q: `player:=${line.player}` })}>
            This player’s lines
          </ToText>
        )}
        <ToText
          to="/admin"
          search={(search) => ({ ...search, q: `_time:[${around[0]}, ${around[1]}]` })}
        >
          The minute around it
        </ToText>
      </Acts>
      <dl className="my-2">
        {Object.entries(line)
          .filter(([field]) => !OWN.includes(field) && field !== "stack")
          .map(([field, value]) => (
            <div
              key={field}
              className="grid grid-cols-[6rem_minmax(0,1fr)_max-content] gap-3 px-2 py-0.5 wrap-anywhere hover:bg-fill sm:grid-cols-[8rem_minmax(0,1fr)_max-content]"
            >
              <dt className="text-dim">{field}</dt>
              <dd>{value}</dd>
              {field !== "_time" && (
                <span className="flex items-start gap-1.5">
                  <Narrow field={field} value={value} />
                  <Narrow field={field} value={value} away />
                </span>
              )}
            </div>
          ))}
      </dl>
      {line.stack && <Written>{line.stack}</Written>}
    </details>
  );
}

// a query that counts (`| stats ...`) shows its rows as a table instead of lines
export function LogsTab() {
  const { range = "24h", q = "" } = route.useSearch();
  const [follow, setFollow] = useState(false);
  const [filter = "", ...pipes] = q.split(" | ");
  const matched = `(${filter.trim() || "*"})`;
  const asked = `_time:${range} ${matched}`;
  // `before` pages to older lines but only for the query it was set on, so a new search starts from the newest
  const [older, setOlder] = useState<{ of: string; before: string }>();
  const before = older?.of === asked ? older.before : undefined;
  const setBefore = (time?: string) => setOlder(time ? { of: asked, before: time } : undefined);
  const counts = pipes.length > 0;
  const found = useLogs(
    counts
      ? `${asked} | ${pipes.join(" | ")}`
      : `${asked}${before ? ` _time:<${before}` : ""} | sort by (_time) desc | limit ${PAGE}`,
    counts ? 1000 : PAGE,
    follow && !before && [topics.adminLogs],
  );
  const over = useLogs(
    perStep(
      range,
      matched,
      Object.keys(LEVELS)
        .map((level) => `count() if (level:=${level}) ${level}`)
        .join(", "),
    ),
    5000,
    follow && [topics.adminLogs],
  );
  const common = useLogs(`${asked} | facets 6`);
  const points = timed(range, over.data);
  const lines = found.data ?? [];
  const fields = [...new Set(lines.flatMap((line) => Object.keys(line)))];
  return (
    <>
      <Filters>
        <Choice options={RANGES} chosen={range} name="range" label="Time" />
        <Setting>
          <FieldLabel className="text-dim text-sm">Follow</FieldLabel>
          <Switch checked={follow} onChange={() => setFollow(!follow)} />
        </Setting>
      </Filters>
      <Section title="Logs">
        <Ask
          name="q"
          label="LogsQL query"
          placeholder="player:=275be6d045c7, _msg:=http status:>=500, level:=error | stats by (route) count() n"
          offers={[
            ...SHORTCUTS.map(([, query]) => query),
            ...COUNTED.map(([field]) => `${field}:=`),
          ]}
        />
        <Acts className="my-3">
          {SHORTCUTS.map(([name, query]) => (
            <ToText key={name} to="/admin" search={(search) => ({ ...search, q: query })}>
              {name}
            </ToText>
          ))}
        </Acts>
        <Failed error={found.error ?? over.error} />
        <Columns
          series={Object.entries(LEVELS).map(([level, ink]) => ({
            name: level,
            ink,
            values: points.map(({ row }) => Number(row?.[level] ?? 0)),
          }))}
          at={(index) => clocked(range, points[index]!.time)}
          label={`Lines found over ${range} by level`}
        />
      </Section>
      <div className={ASIDE}>
        <Section title="In Common">
          <Common fields={COUNTED} rows={common.data} />
        </Section>
        <Section
          title={counts ? "Counted" : "Lines"}
          note={
            counts
              ? undefined
              : before
                ? `Before ${when(before)}`
                : follow
                  ? "Following the newest"
                  : "The newest"
          }
        >
          {counts ? (
            <Table<Line>
              label="Counted"
              rows={lines}
              first={100}
              empty="The query counted nothing."
              columns={fields.map((field) => ({
                name: field,
                of: (row) =>
                  row[field] !== "" && !Number.isNaN(Number(row[field]))
                    ? Number(row[field])
                    : (row[field] ?? ""),
                show: (row) => row[field],
              }))}
            />
          ) : (
            <>
              {lines.map((line, at) => (
                // lines with the same `_time` are keyed by their rank among them, counted from the oldest
                <Found
                  key={`${line._time} ${lines.slice(at).filter((each) => each._time === line._time).length}`}
                  line={line}
                />
              ))}
              {found.data?.length === 0 && <Note>No line matches.</Note>}
              <Acts className="mt-3 empty:hidden">
                {lines.length === PAGE && (
                  <Button look="glass" onClick={() => setBefore(lines.at(-1)!._time)}>
                    Older lines
                  </Button>
                )}
                {before && (
                  <Button look="glass" onClick={() => setBefore(undefined)}>
                    Back to the newest
                  </Button>
                )}
              </Acts>
            </>
          )}
        </Section>
      </div>
    </>
  );
}
