import { ToText } from "../links";
import { BAD, Columns, Filled, Shares, Trend, WARN } from "../plots";
import { Section } from "../primitives";
import {
  Beside,
  Choice,
  clocked,
  Failed,
  Filters,
  type Line,
  Pick,
  percent,
  perStep,
  quoted,
  RANGES,
  route,
  searching,
  Table,
  Tile,
  Tiles,
  timed,
  useLogs,
  when,
} from "./shared";

const STATUS = {
  "2xx": "status:<300",
  "3xx": "status:>=300 status:<400",
  "4xx": "status:>=400 status:<500",
  "5xx": "status:>=500",
};
const INKS = { "2xx": "plate-white", "3xx": "plate-line", "4xx": WARN, "5xx": BAD };
const COUNTED = `count() n, ${Object.entries(STATUS)
  .map(([name, picked]) => `count() if (${picked}) as "${name}"`)
  .join(", ")}, quantile(0.5, ms) p50, quantile(0.95, ms) p95, quantile(0.99, ms) p99`;
const ms = (value: number) => `${Math.round(value).toLocaleString("en")} ms`;
const number = (row: Line | undefined, field: string) => Number(row?.[field] ?? 0);

function Asking({ field, asked }: { field: "client" | "country" | "player"; asked: string }) {
  const { data = [], error } = useLogs(
    `${asked} ${field}:* | stats by (${field}) count() n | sort by (n) desc | limit 8`,
  );
  return (
    <Section title={`By ${field[0]!.toUpperCase()}${field.slice(1)}`}>
      <Failed error={error} />
      <Shares
        rows={data.map((row) => [
          field === "client" ? (
            <ToText key="name" to="/admin" search={(search) => ({ ...search, client: row.client })}>
              {row.client}
            </ToText>
          ) : (
            <ToText key="name" to="/admin" search={searching(`_msg:=http ${field}:=${row[field]}`)}>
              {row[field]}
            </ToText>
          ),
          Number(row.n),
        ])}
      />
    </Section>
  );
}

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
  const over = useLogs(perStep(range, picked, COUNTED));
  // not narrowed to the picked route, as this list is where a route is picked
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
  const requests = (label: string, rows: Line[] | undefined) => (
    <Table
      label={label}
      rows={rows ?? []}
      first={10}
      empty="None over this time."
      columns={[
        {
          name: "When",
          of: (row) => Date.parse(row._time!),
          show: (row) => (
            <ToText to="/admin" search={searching(`rid:=${row.rid}`)}>
              {when(row._time!)}
            </ToText>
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
      <Filters>
        <Choice options={RANGES} chosen={range} name="range" label="Time" />
      </Filters>
      <Filters>
        <Pick
          name="route"
          label="Route"
          any="Every route"
          options={(routes.data ?? []).map((row) => row.route!)}
        />
        <Pick name="status" label="Status" options={Object.keys(STATUS)} />
        <Pick name="client" label="Client" options={["browser", "game", "bot"]} />
      </Filters>
      <Failed error={now.error ?? over.error ?? routes.error} />
      <Tiles>
        <Tile
          label="Requests"
          value={number(total, "n")}
          change={[number(total, "n"), number(was, "n")]}
          trend={points.map(({ row }) => number(row, "n"))}
        />
        {(
          [
            ["5xx", "Failed, 5xx", 2],
            ["4xx", "Refused, 4xx", 1],
          ] as const
        ).map(([part, label, digits]) => (
          <Tile
            key={part}
            label={label}
            value={percent(number(total, part), number(total, "n"), digits)}
            change={[
              number(total, part) / Math.max(1, number(total, "n")),
              number(was, part) / Math.max(1, number(was, "n")),
            ]}
            better="less"
            trend={points.map(({ row }) => number(row, part))}
          />
        ))}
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
      <Beside>
        <Section title="Requests by Status">
          <Columns
            series={Object.keys(STATUS).map((name) => ({
              name,
              values: points.map(({ row }) => number(row, name)),
              ink: INKS[name as keyof typeof INKS],
            }))}
            at={at}
            label={`Requests over ${range} by how they ended`}
          />
        </Section>
        <Section title="How Long They Took">
          <Trend
            series={["p50", "p95", "p99"].map((part) => ({
              name: part === "p50" ? "Half under" : `${part.slice(1)}% under`,
              values: points.map(({ row }) => number(row, part)),
            }))}
            at={at}
            unit={ms}
            label={`How long half, 95% and 99% of the requests took over ${range}`}
          />
        </Section>
      </Beside>
      <Section title="Routes">
        <Table
          label="Routes"
          rows={routes.data ?? []}
          first={15}
          empty="No request over this time."
          columns={[
            {
              name: "Route",
              of: (row) => row.route!,
              show: (row) => (
                <ToText to="/admin" search={(last) => ({ ...last, route: row.route })}>
                  {row.route}
                </ToText>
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
              name: "Time spent",
              of: (row) => Number(row.spent),
              show: (row) => (
                <Filled value={Number(row.spent)} high={spent} className="inline-block min-w-32">
                  {(Number(row.spent) / 1000).toFixed(1)} s
                </Filled>
              ),
            },
            {
              name: "",
              of: (row) => row.route!,
              show: (row) => (
                <ToText to="/admin" search={searching(`_msg:=http route:=${quoted(row.route!)}`)}>
                  Lines
                </ToText>
              ),
            },
          ]}
        />
      </Section>
      <Section title="Slowest">
        <Failed error={slow.error} />
        {requests("Slowest", slow.data)}
      </Section>
      <Section title="Failed">
        <Failed error={failed.error} />
        {requests("Failed", failed.data)}
      </Section>
      <Beside>
        {(["client", "country", "player"] as const).map((field) => (
          <Asking key={field} field={field} asked={asked} />
        ))}
      </Beside>
    </>
  );
}
