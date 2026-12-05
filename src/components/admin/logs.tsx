import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Columns } from "../plots";
import {
  Ask,
  Choice,
  Common,
  clocked,
  Failed,
  type Line,
  Narrow,
  Panel,
  RANGES,
  route,
  STEP,
  Table,
  timed,
  useLogs,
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
// what a line shows closed, the rest opens with it
const SHOWN = ["method", "route", "status", "ms", "code", "error", "message", "room", "song"];
/** The fields the lines found are counted by, each value narrowing the search to it or away from it. */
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
const LEVELS = { info: "rgb(255 255 255 / 0.5)", warn: "var(--warn)", error: "var(--bad)" };
const PAGE = 200;
// the lines' own fields, which say nothing to narrow by
const OWN = ["_stream", "_stream_id"];

function Found({ line }: { line: Line }) {
  const time = Date.parse(line._time!);
  const around = [time - 30_000, time + 30_000].map((at) => new Date(at).toISOString());
  return (
    <details className="admin-line">
      <summary>
        <span className="meta">{when(line._time!)}</span>
        <b className={`admin-${line.level}`}>{line._msg}</b>
        {line.player && <span>{line.player}</span>}
        {SHOWN.map((field) => line[field] && <span key={field}>{line[field]}</span>)}
      </summary>
      <p className="admin-acts">
        {line.rid && (
          <Link to="/admin" search={(search) => ({ ...search, q: `rid:=${line.rid}` })}>
            Its request
          </Link>
        )}
        {line.player && (
          <Link to="/admin" search={(search) => ({ ...search, q: `player:=${line.player}` })}>
            This player’s lines
          </Link>
        )}
        <Link
          to="/admin"
          search={(search) => ({ ...search, q: `_time:[${around[0]}, ${around[1]}]` })}
        >
          The minute around it
        </Link>
      </p>
      <dl>
        {Object.entries(line)
          .filter(([field]) => !OWN.includes(field) && field !== "stack")
          .map(([field, value]) => (
            <div key={field}>
              <dt>{field}</dt>
              <dd>{value}</dd>
              {field !== "_time" && (
                <span>
                  <Narrow field={field} value={value} />
                  <Narrow field={field} value={value} away />
                </span>
              )}
            </div>
          ))}
      </dl>
      {line.stack && <pre>{line.stack}</pre>}
    </details>
  );
}

/**
 * The logs to search: a LogsQL query over a time, how many lines it finds over that time by level, what they have
 * in common to narrow by, and the lines, newest first, each opening on its fields. A query that counts
 * (`| stats ...`) shows its rows as a table instead.
 */
export function LogsTab() {
  const { range = "24h", q = "" } = route.useSearch();
  const [follow, setFollow] = useState(false);
  const [filter = "", ...pipes] = q.split(" | ");
  const asked = `_time:${range} (${filter.trim() || "*"})`;
  // the lines shown are those before a time, the newest without it: a new search starts from the newest again
  const [older, setOlder] = useState<{ of: string; before: string }>();
  const before = older?.of === asked ? older.before : undefined;
  const setBefore = (time?: string) => setOlder(time ? { of: asked, before: time } : undefined);
  const counts = pipes.length > 0;
  const found = useLogs(
    counts
      ? `${asked} | ${pipes.join(" | ")}`
      : `${asked}${before ? ` _time:<${before}` : ""} | sort by (_time) desc | limit ${PAGE}`,
    counts ? 1000 : PAGE,
    follow && !before ? 5000 : 0,
  );
  const over = useLogs(
    `${asked} | stats by (_time:${STEP[range]}) ${Object.keys(LEVELS)
      .map((level) => `count() if (level:=${level}) ${level}`)
      .join(", ")}`,
    5000,
    follow ? 5000 : 0,
  );
  const common = useLogs(`${asked} | facets 6`);
  const points = timed(range, over.data);
  const lines = found.data ?? [];
  const fields = [...new Set(lines.flatMap((line) => Object.keys(line)))];
  return (
    <>
      <div className="admin-filters">
        <Choice options={RANGES} chosen={range} name="range" label="Time" />
        <button
          type="button"
          className="seg-option"
          aria-pressed={follow}
          onClick={() => setFollow(!follow)}
        >
          Follow
        </button>
      </div>
      <Panel title="Logs">
        <Ask
          name="q"
          label="LogsQL query"
          placeholder="player:=275be6d045c7, _msg:=http status:>=500, level:=error | stats by (route) count() n"
          offers={[
            ...SHORTCUTS.map(([, query]) => query),
            ...COUNTED.map(([field]) => `${field}:=`),
          ]}
        />
        <p className="admin-acts">
          {SHORTCUTS.map(([name, query]) => (
            <Link key={name} to="/admin" search={(search) => ({ ...search, q: query })}>
              {name}
            </Link>
          ))}
        </p>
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
      </Panel>
      <div className="admin-logs">
        <Panel title="In Common">
          <Common fields={COUNTED} rows={common.data} />
        </Panel>
        <Panel
          title={counts ? "Counted" : "Lines"}
          side={
            !counts && (
              <span className="panel-count">
                {before ? `Before ${when(before)}` : follow ? "Following the newest" : "The newest"}
              </span>
            )
          }
        >
          {counts ? (
            <Table<Line>
              rows={lines}
              first={100}
              empty="The query counted nothing."
              columns={fields.map((field) => ({
                name: field,
                // a column of numbers sorts as numbers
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
                // lines of one instant are told apart by their place among them, counted from the oldest
                <Found
                  key={`${line._time} ${lines.slice(at).filter((each) => each._time === line._time).length}`}
                  line={line}
                />
              ))}
              {found.data?.length === 0 && <p className="meta">No line matches.</p>}
              <p className="admin-acts">
                {lines.length === PAGE && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setBefore(lines.at(-1)!._time)}
                  >
                    Older lines
                  </button>
                )}
                {before && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setBefore(undefined)}
                  >
                    Back to the newest
                  </button>
                )}
              </p>
            </>
          )}
        </Panel>
      </div>
    </>
  );
}
