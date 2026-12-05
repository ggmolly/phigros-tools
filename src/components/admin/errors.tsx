import { getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";
import type { Asked } from "../../admin";
import { Columns, Shares, Spark } from "../plots";
import {
  Act,
  Ask,
  ago,
  buckets,
  Chip,
  Choice,
  Common,
  clocked,
  Failed,
  type Line,
  Panel,
  Pick,
  quoted,
  RANGES,
  route,
  STEP,
  searching,
  sum,
  Table,
  Tile,
  Tiles,
  useAdmin,
  useLogs,
  when,
} from "./shared";

/*
 * The errors the logs hold, as things to do: the server's own, those pages told and those the game told
 * (server/routes/api/errors.post.ts), each kind of error once with how often it happens and where. An admin says one
 * is read, or fixed in what comes next (error_marks in server/schema.ts): a fixed one is out of the way until a
 * later release or build has it again.
 */

/**
 * Where errors come from: the lines that are theirs, the fields that tell one error from another, those that say
 * where it happens (the first is its version: a build of the site, a release of Phigros++), and what else is worth
 * counting of one.
 */
const SOURCES = {
  server: {
    name: "Server",
    picked: "level:=error",
    by: ["_msg", "error", "message", "route", "status"],
    where: ["build"],
    counted: ["proc", "route", "player"],
  },
  page: {
    name: "Pages",
    picked: '_msg:="client.error"',
    by: ["message"],
    where: ["build", "browser"],
    counted: ["path", "kind", "device", "country"],
  },
  game: {
    name: "Game",
    picked: '_msg:="game.error"',
    by: ["message"],
    where: ["phigrospp", "game", "os"],
    counted: ["path", "song", "language", "country", "installed"],
  },
} as const;
type Source = keyof typeof SOURCES;
const NAMES = Object.keys(SOURCES) as Source[];
/** What narrows the errors to where they happen, each a field of their lines. */
const WHERE = [
  ["phigrospp", "Phigros++"],
  ["game", "Game"],
  ["os", "System"],
  ["build", "Build"],
  ["browser", "Browser"],
] as const;
const LABELS: Record<string, string> = {
  ...Object.fromEntries(WHERE),
  path: "Page or scene",
  installed: "Mods installed",
};
/** The fields the errors' lines are counted by, each value narrowing them to it or away from it. */
const COMMON = [
  ...WHERE,
  ["route", "Route"],
  ["path", "Page or scene"],
  ["status", "Status"],
  ["kind", "Kind"],
  ["device", "Device"],
  ["country", "Country"],
  ["player", "Player"],
  ["song", "Song"],
] as const;
const STATES = { new: "New", back: "Back", read: "Read", fixed: "Fixed" };
type State = keyof typeof STATES;
const KINDS: Record<State, string> = { new: "new", back: "bad", read: "", fixed: "good" };

// what a line says went wrong: a request that failed has no words of its own
const said = (row: Line) =>
  row._msg === "http"
    ? `${row.status} on ${row.route}`
    : [row._msg?.endsWith(".error") ? "" : row._msg, row.error || row.message]
        .filter(Boolean)
        .join(": ");
// the same error on two devices differs by the folders its files are in and by the ids in it: they're one
const shape = (text: string) =>
  text
    .replace(/(^|[\s'"(])(?:\/[^\s/:'"]+){2,}\//g, "$1…/")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22}/gi, "…");
const newer = (version: string, than: string) =>
  version.localeCompare(than, "en", { numeric: true }) > 0;

type Mark = Asked["marks"][number];
interface Issue {
  source: Source;
  message: string;
  state: State;
  mark?: Mark;
  n: number;
  first: number;
  last: number;
  /** How many in each column of the time shown. */
  trend: number[];
  /** When each version it happens in first and last had it. */
  versions: Map<string, { first: number; last: number }>;
  /** The values of the source's `by` that are this error, as LogsQL picks their lines. */
  lines: Set<string>;
}

// the lines of an error, whatever variants of it were told, and the query narrowing them
const linesOf = (issue: Issue, narrowed: string) =>
  `${SOURCES[issue.source].picked} (${[...issue.lines].slice(0, 20).join(" or ")})${narrowed}`;
const markOf = (issue: Issue, state: string, version: string) =>
  JSON.stringify({ source: issue.source, message: issue.message, state, version });

/** One error opened: what to say of it, its last stack, and where it happens the most. */
function Opened({
  issue,
  range,
  narrowed,
  version,
  marked,
}: {
  issue: Issue;
  range: string;
  narrowed: string;
  version: string;
  marked: () => void;
}) {
  const asked = `_time:${range} ${linesOf(issue, narrowed)}`;
  const last = useLogs(`${asked} | sort by (_time desc) | limit 1`);
  const counts = useLogs(`${asked} | facets 6 keep_const_fields`);
  const { where, counted } = SOURCES[issue.source];
  const say = (state: string) => markOf(issue, state, version);
  const [line] = last.data ?? [];
  return (
    <div className="admin-opened">
      <p className="admin-message">{issue.message}</p>
      <p className="admin-acts">
        {issue.state !== "read" && (
          <Act what="mark" text={say("read")} then={marked} ghost>
            Mark as read
          </Act>
        )}
        {issue.state !== "fixed" && (
          <Act what="mark" text={say("fixed")} then={marked}>
            Fixed in the next release
          </Act>
        )}
        {issue.mark && (
          <Act what="mark" text={say("")} then={marked} ghost>
            Mark as new again
          </Act>
        )}
        <Link
          to="/admin"
          search={(search) => ({ ...searching(linesOf(issue, narrowed)), range: search.range })}
        >
          Its lines
        </Link>
      </p>
      {issue.mark && (
        <p className="meta">
          {issue.mark.state === "read" ? "Read" : `Said fixed after ${issue.mark.version}`} by{" "}
          {issue.mark.by} on {when(issue.mark.at)}
          {issue.state === "back" && ", and seen since in a later version"}.
        </p>
      )}
      <Failed error={last.error ?? counts.error} />
      {line?.stack && <pre>{line.stack}</pre>}
      <div className="admin-counted">
        {[...where, ...counted].map((field) => {
          const rows = (counts.data ?? []).filter((row) => row.field_name === field);
          return (
            rows.length > 0 && (
              <div key={field}>
                <h3>{LABELS[field] ?? field}</h3>
                <Shares rows={rows.map((row) => [row.field_value, Number(row.hits)])} />
              </div>
            )
          );
        })}
      </div>
    </div>
  );
}

/** Says every error shown is read, one after the other as the button of one does. */
function MarkAll({ marks, then }: { marks: string[]; then: () => void }) {
  const [said, setSaid] = useState("");
  const markAll = async () => {
    if (!confirm(`Mark the ${marks.length} errors shown as read?`)) return;
    for (const [at, text] of marks.entries()) {
      setSaid(`${at} of ${marks.length}`);
      const response = await fetch("/api/admin/mark", { method: "POST", body: text });
      if (!response.ok) return setSaid(`Refused with ${response.status}`);
    }
    setSaid("Done");
    then();
  };
  return (
    <span className="admin-act">
      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => void markAll().catch((error: Error) => setSaid(error.message))}
      >
        Mark all as read
      </button>
      {said && <span className="meta">{said}</span>}
    </span>
  );
}

/** The errors over a time, by kind: those to look at first, each opening on its stack, where it happens and what to say of it. */
export function ErrorsTab() {
  const search = route.useSearch();
  const { range = "7d", source, state, q = "" } = search;
  const { build } = route.useLoaderData();
  const { phigrospp } = getRouteApi("__root__").useLoaderData();
  const marks = useAdmin("marks");
  // a LogsQL query narrows the lines counted, as on the Logs tab
  const narrowed = q.trim() ? ` (${q.trim()})` : "";
  const picked = (source ? [source] : NAMES).map((from) => SOURCES[from].picked);
  const common = useLogs(`_time:${range} (${picked.join(" or ")})${narrowed} | facets 6`);
  // every column of the time with what each error counted in it, wherever it happened: the rest is counted from these
  const told = (from: Source) => {
    const { picked, by, where } = SOURCES[from];
    return `_time:${range} ${picked}${narrowed} | stats by (_time:${STEP[range]}, ${[...by, ...where].join(", ")}) count() n, min(_time) first, max(_time) last`;
  };
  // what comes next is after the latest release, or after a newer version that already has the error
  const versionOf = (issue: Issue) =>
    issue.source === "game"
      ? [phigrospp ?? "", ...issue.versions.keys()].reduce((a, b) => (newer(b, a) ? b : a))
      : build;
  const found = {
    server: useLogs(told("server")),
    page: useLogs(told("page")),
    game: useLogs(told("game")),
  };
  const times = buckets(range);
  const column = new Map(times.map((time, at) => [time, at]));
  const all = NAMES.flatMap((from) => (found[from].data ?? []).map((row) => ({ from, row })));
  const kept = all.filter(
    ({ from, row }) =>
      (!source || from === source) &&
      WHERE.every(([field]) => !search[field] || row[field] === search[field]),
  );
  const issues = new Map<string, Issue>();
  for (const { from, row } of kept) {
    const message = shape(said(row));
    const key = `${from}\n${message}`;
    const issue: Issue = issues.get(key) ?? {
      source: from,
      message,
      state: "new",
      n: 0,
      first: Number.POSITIVE_INFINITY,
      last: 0,
      trend: times.map(() => 0),
      versions: new Map(),
      lines: new Set(),
    };
    const [first, last, n] = [Date.parse(row.first!), Date.parse(row.last!), Number(row.n)];
    const version = row[SOURCES[from].where[0]] ?? "";
    const seen = issue.versions.get(version) ?? { first, last };
    issue.versions.set(version, {
      first: Math.min(first, seen.first),
      last: Math.max(last, seen.last),
    });
    issue.n += n;
    issue.first = Math.min(issue.first, first);
    issue.last = Math.max(issue.last, last);
    issue.trend[column.get(Date.parse(row._time!)) ?? 0]! += n;
    issue.lines.add(
      `(${SOURCES[from].by.map((field) => `${field}:=${quoted(row[field] ?? "")}`).join(" ")})`,
    );
    issues.set(key, issue);
  }
  for (const issue of issues.values()) {
    const mark = marks.data?.find(
      (each) => each.source === issue.source && each.message === issue.message,
    );
    if (!mark) continue;
    issue.mark = mark;
    // fixed after a release of Phigros++: a later one has it. after a build of the site: another one has it since
    const back = [...issue.versions].some(([version, seen]) =>
      issue.source === "game"
        ? newer(version, mark.version)
        : version !== mark.version && seen.first > mark.at,
    );
    issue.state = mark.state === "read" ? "read" : back ? "back" : "fixed";
  }
  const listed = [...issues.values()];
  const counted = (of: State) => listed.filter((issue) => issue.state === of).length;
  const shown = listed.filter((issue) =>
    state === "all"
      ? true
      : state
        ? issue.state === state
        : issue.state === "new" || issue.state === "back",
  );
  const rank = (issue: Issue) => Object.keys(STATES).indexOf(issue.state);
  const unread = shown.filter((issue) => issue.state !== "read");
  return (
    <>
      <div className="admin-filters">
        <Choice options={RANGES} chosen={range} name="range" label="Time" />
        <Pick
          name="source"
          label="From"
          any="Everywhere"
          options={NAMES.map((name) => [name, SOURCES[name].name])}
        />
        <Pick
          name="state"
          label="State"
          any="New or back"
          options={[
            ["read", "Read"],
            ["fixed", "Fixed"],
            ["all", "All"],
          ]}
        />
        {WHERE.map(([field, label]) => (
          <Pick
            key={field}
            name={field}
            label={label}
            options={[...new Set(all.flatMap(({ row }) => row[field] ?? []))].sort((a, b) =>
              b.localeCompare(a, "en", { numeric: true }),
            )}
          />
        ))}
      </div>
      <Ask
        name="q"
        label="LogsQL query"
        placeholder='-route:="/.env", country:=FR, browser:=Chrome, player:=275be6d045c7'
        offers={COMMON.map(([field]) => `${field}:=`)}
      />
      <Failed
        error={
          found.server.error ?? found.page.error ?? found.game.error ?? marks.error ?? common.error
        }
      />
      <Tiles>
        <Tile label="New errors" value={counted("new")} />
        <Tile label="Back after a fix" value={counted("back")} />
        <Tile label="Read" value={counted("read")} />
        <Tile label="Fixed" value={counted("fixed")} />
        <Tile
          label="Times an error happened"
          value={sum(listed.map((issue) => issue.n))}
          trend={times.map((_, at) => sum(listed.map((issue) => issue.trend[at]!)))}
        />
      </Tiles>
      <Panel title="Errors Over Time">
        <Columns
          series={NAMES.map((from, n) => ({
            name: SOURCES[from].name,
            values: times.map((_, at) =>
              sum(listed.filter((issue) => issue.source === from).map((issue) => issue.trend[at]!)),
            ),
            ink: ["var(--c1)", "var(--c2)", "var(--c3)"][n],
          }))}
          at={(index) => clocked(range, times[index]!)}
          label={`Errors over ${range} by where they come from`}
        />
      </Panel>
      <div className="admin-logs">
        <Panel title="In Common">
          <Common fields={COMMON} rows={common.data} />
        </Panel>
        <Panel
          title="Errors"
          side={
            <span className="panel-count">
              {unread.length > 0 && (
                <MarkAll
                  marks={unread.map((issue) => markOf(issue, "read", versionOf(issue)))}
                  then={marks.again}
                />
              )}{" "}
              {shown.length} kinds of error
            </span>
          }
        >
          <Table
            rows={shown}
            by={[5, true]}
            first={40}
            id={(issue) => `${issue.source}\n${issue.message}`}
            empty="No error to show: none happened over this time, or all are read or fixed."
            more={(issue) => (
              <Opened
                issue={issue}
                range={range}
                narrowed={narrowed}
                version={versionOf(issue)}
                marked={marks.again}
              />
            )}
            columns={[
              {
                name: "State",
                of: rank,
                show: (issue) => (
                  <Chip kind={KINDS[issue.state]}>
                    {issue.state === "fixed"
                      ? `Fixed after ${issue.mark!.version}`
                      : STATES[issue.state]}
                  </Chip>
                ),
              },
              { name: "From", of: (issue) => SOURCES[issue.source].name },
              {
                name: "Error",
                of: (issue) => issue.message,
                show: (issue) => <span className="admin-cut">{issue.message}</span>,
              },
              {
                name: "Over time",
                of: (issue) => sum(issue.trend.slice(-Math.ceil(issue.trend.length / 4))),
                show: (issue) => <Spark values={issue.trend} />,
              },
              { name: "Times", of: (issue) => issue.n },
              {
                name: "Last",
                of: (issue) => issue.last,
                show: (issue) => <span title={when(issue.last)}>{ago(issue.last)}</span>,
              },
              {
                name: "First",
                of: (issue) => issue.first,
                show: (issue) => <span title={when(issue.first)}>{ago(issue.first)}</span>,
              },
              {
                name: "In",
                of: (issue) => [...issue.versions.keys()].sort().join(" "),
                show: (issue) =>
                  [...issue.versions.keys()]
                    .sort((a, b) => b.localeCompare(a, "en", { numeric: true }))
                    .slice(0, 2)
                    .join(", ") +
                  (issue.versions.size > 2 ? ` and ${issue.versions.size - 2} more` : ""),
              },
            ]}
          />
        </Panel>
      </div>
    </>
  );
}
