import { Link } from "@tanstack/react-router";
import { Columns, Shares, Trend } from "../plots";
import {
  Choice,
  clocked,
  Failed,
  type Line,
  Panel,
  Pick,
  percent,
  quoted,
  RANGES,
  route,
  STEP,
  searching,
  Table,
  Tile,
  Tiles,
  timed,
  useLogs,
  when,
} from "./shared";

/** The statuses a request ends with, by their hundreds, as LogsQL picks them. */
const STATUS = {
  "2xx": "status:<300",
  "3xx": "status:>=300 status:<400",
  "4xx": "status:>=400 status:<500",
  "5xx": "status:>=500",
};
const INKS = { "4xx": "var(--warn)", "5xx": "var(--bad)" };
// what a set of requests counts: how many, how they ended, and how long half, 95% and 99% of them took
const COUNTED = `count() n, ${Object.entries(STATUS)
  .map(([name, picked]) => `count() if (${picked}) as "${name}"`)
  .join(", ")}, quantile(0.5, ms) p50, quantile(0.95, ms) p95, quantile(0.99, ms) p99`;
const ms = (value: number) => `${Math.round(value).toLocaleString("en")} ms`;
const number = (row: Line | undefined, field: string) => Number(row?.[field] ?? 0);

/** Who asks, by a field of the requests: pressing one narrows the tab to it, or leads to its lines. */
function Asking({ field, asked }: { field: "client" | "country" | "player"; asked: string }) {
  const { data = [], error } = useLogs(
    `${asked} ${field}:* | stats by (${field}) count() n | sort by (n) desc | limit 8`,
  );
  return (
    <Panel title={`By ${field[0]!.toUpperCase()}${field.slice(1)}`}>
      <Failed error={error} />
      <Shares
        rows={data.map((row) => [
          field === "client" ? (
            <Link key="name" to="/admin" search={(search) => ({ ...search, client: row.client })}>
              {row.client}
            </Link>
          ) : (
            <Link key="name" to="/admin" search={searching(`_msg:=http ${field}:=${row[field]}`)}>
              {row[field]}
            </Link>
          ),
          Number(row.n),
        ])}
      />
    </Panel>
  );
}

/**
 * The requests over a time, narrowed to a route, a kind of status or of client: how many, how they ended and how
 * long they took against the time before, then each route to sort, the slowest and the failed, each leading to its
 * lines.
 */
export function RequestsTab() {
  const search = route.useSearch();
  const { range = "24h" } = search;
  const status = search.status as keyof typeof STATUS | undefined;
  const narrowed = [
    "_msg:=http",
    status && STATUS[status],
    search.client && `client:=${search.client}`,
  ]
    .filter(Boolean)
    .join(" ");
  const picked = `${narrowed}${search.route ? ` route:=${quoted(search.route)}` : ""}`;
  const asked = `_time:${range} ${picked}`;
  const now = useLogs(`${asked} | stats ${COUNTED}`);
  const before = useLogs(`_time:${range} offset ${range} ${picked} | stats ${COUNTED}`);
  const over = useLogs(`${asked} | stats by (_time:${STEP[range]}) ${COUNTED}`);
  // every route, whichever is picked: the list is where one is picked from
  const routes = useLogs(
    `_time:${range} ${narrowed} | stats by (route) ${COUNTED}, sum(ms) spent | sort by (n) desc | limit 400`,
  );
  const slow = useLogs(`${asked} | sort by (ms desc) | limit 30`);
  const failed = useLogs(`${asked} status:>=500 | sort by (_time desc) | limit 30`);
  const points = timed(range, over.data);
  const at = (index: number) => clocked(range, points[index]!.time);
  const [total] = now.data ?? [];
  const [was] = before.data ?? [];
  const spent = Math.max(1, ...(routes.data ?? []).map((row) => Number(row.spent)));
  const requests = (rows: Line[] | undefined) => (
    <Table
      rows={rows ?? []}
      first={10}
      empty="None over this time."
      columns={[
        {
          name: "When",
          of: (row) => Date.parse(row._time!),
          show: (row) => (
            <Link to="/admin" search={searching(`rid:=${row.rid}`)}>
              {when(row._time!)}
            </Link>
          ),
        },
        { name: "Route", of: (row) => `${row.method} ${row.route}` },
        { name: "Status", of: (row) => Number(row.status), show: (row) => row.status },
        { name: "Took", of: (row) => Number(row.ms), show: (row) => ms(Number(row.ms)) },
        { name: "Player", of: (row) => row.player ?? "" },
        { name: "Client", of: (row) => row.client ?? "" },
        { name: "Build", of: (row) => row.build ?? "" },
      ]}
    />
  );
  return (
    <>
      <div className="admin-filters">
        <Choice options={RANGES} chosen={range} name="range" label="Time" />
        <Pick
          name="route"
          label="Route"
          any="Every route"
          options={(routes.data ?? []).map((row) => row.route!)}
        />
        <Pick name="status" label="Status" options={Object.keys(STATUS)} />
        <Pick name="client" label="Client" options={["browser", "game", "bot"]} />
      </div>
      <Failed error={now.error ?? over.error ?? routes.error} />
      <Tiles>
        <Tile
          label="Requests"
          value={number(total, "n")}
          change={[number(total, "n"), number(was, "n")]}
          trend={points.map(({ row }) => number(row, "n"))}
        />
        <Tile
          label="Failed, 5xx"
          value={percent(number(total, "5xx"), number(total, "n"), 2)}
          change={[
            number(total, "5xx") / Math.max(1, number(total, "n")),
            number(was, "5xx") / Math.max(1, number(was, "n")),
          ]}
          better="less"
          trend={points.map(({ row }) => number(row, "5xx"))}
        />
        <Tile
          label="Refused, 4xx"
          value={percent(number(total, "4xx"), number(total, "n"), 1)}
          change={[
            number(total, "4xx") / Math.max(1, number(total, "n")),
            number(was, "4xx") / Math.max(1, number(was, "n")),
          ]}
          better="less"
          trend={points.map(({ row }) => number(row, "4xx"))}
        />
        {(["p50", "p95", "p99"] as const).map((part) => (
          <Tile
            key={part}
            label={part === "p50" ? "Half took under" : `${part.slice(1)}% took under`}
            value={ms(number(total, part))}
            change={[number(total, part), number(was, part)]}
            better="less"
            trend={points.map(({ row }) => number(row, part))}
          />
        ))}
      </Tiles>
      <div className="admin-cols">
        <Panel title="Requests by Status">
          <Columns
            series={Object.keys(STATUS).map((name) => ({
              name,
              values: points.map(({ row }) => number(row, name)),
              ink:
                INKS[name as keyof typeof INKS] ??
                (name === "2xx" ? "rgb(255 255 255 / 0.85)" : "rgb(255 255 255 / 0.4)"),
            }))}
            at={at}
            label={`Requests over ${range} by how they ended`}
          />
        </Panel>
        <Panel title="How Long They Took">
          <Trend
            series={["p50", "p95", "p99"].map((part) => ({
              name: part === "p50" ? "Half under" : `${part.slice(1)}% under`,
              values: points.map(({ row }) => number(row, part)),
            }))}
            at={at}
            unit={ms}
            label={`How long half, 95% and 99% of the requests took over ${range}`}
          />
        </Panel>
      </div>
      <Panel title="Routes">
        <Table
          rows={routes.data ?? []}
          first={15}
          empty="No request over this time."
          columns={[
            {
              name: "Route",
              of: (row) => row.route!,
              show: (row) => (
                <Link to="/admin" search={(last) => ({ ...last, route: row.route })}>
                  {row.route}
                </Link>
              ),
            },
            { name: "Requests", of: (row) => Number(row.n) },
            { name: "Failed", of: (row) => Number(row["5xx"]) },
            { name: "Refused", of: (row) => Number(row["4xx"]) },
            {
              name: "Half under",
              of: (row) => Number(row.p50),
              show: (row) => ms(Number(row.p50)),
            },
            { name: "95% under", of: (row) => Number(row.p95), show: (row) => ms(Number(row.p95)) },
            { name: "99% under", of: (row) => Number(row.p99), show: (row) => ms(Number(row.p99)) },
            {
              // where the server's time goes: a route asked often costs more than a slow one asked once
              name: "Time spent",
              of: (row) => Number(row.spent),
              show: (row) => (
                <span
                  className="admin-bar"
                  style={{ "--share": Number(row.spent) / spent } as never}
                >
                  {(Number(row.spent) / 1000).toFixed(1)} s
                </span>
              ),
            },
            {
              name: "",
              of: (row) => row.route!,
              show: (row) => (
                <Link to="/admin" search={searching(`_msg:=http route:=${quoted(row.route!)}`)}>
                  Lines
                </Link>
              ),
            },
          ]}
        />
      </Panel>
      <Panel title="Slowest">
        <Failed error={slow.error} />
        {requests(slow.data)}
      </Panel>
      <Panel title="Failed">
        <Failed error={failed.error} />
        {requests(failed.data)}
      </Panel>
      <div className="admin-cols">
        {(["client", "country", "player"] as const).map((field) => (
          <Asking key={field} field={field} asked={asked} />
        ))}
      </div>
    </>
  );
}
