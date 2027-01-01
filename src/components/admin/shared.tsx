import { getRouteApi, Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import * as v from "valibot";
import type { Asked } from "../../admin";
import { catalogSong } from "../../catalog";
import type { Line } from "../../errors";
import { useLiveData } from "../../live";
import { tagNumber } from "../../plays";
import type { PunishmentKind } from "../../punishments";
import { percent, Spark, sum } from "../plots";
import { Group } from "../primitives";

export { percent, sum };

export const route = getRouteApi("/admin");

export const TABS = [
  "traffic",
  "players",
  "game",
  "discord",
  "requests",
  "errors",
  "logs",
  "live",
  "tools",
] as const;
export const RANGES = ["1h", "24h", "7d", "30d", "90d", "365d"] as const;
type Range = (typeof RANGES)[number];
const STEP: Record<Range, string> = {
  "1h": "1m",
  "24h": "30m",
  "7d": "3h",
  "30d": "12h",
  "90d": "1d",
  "365d": "5d",
};
export const DAYS = [7, 30, 90, 365] as const;

const text = v.optional(v.string());
export const Search = v.object({
  tab: v.optional(v.picklist(TABS)),
  range: v.optional(v.picklist(RANGES)),
  days: v.optional(v.picklist(DAYS)),
  q: text,
  find: text,
  replay: text,
  route: text,
  status: text,
  client: text,
  source: v.optional(v.picklist(["server", "page", "game"])),
  state: v.optional(v.picklist(["read", "fixed", "all"])),
  phigrospp: text,
  game: text,
  os: text,
  build: text,
  browser: text,
  player: text,
});

const UNITS = { m: 60_000, h: 3_600_000, d: 86_400_000 };
// ms of a LogsQL duration like 15m, 24h or 7d
const span = (written: string) =>
  Number.parseInt(written, 10) * UNITS[written.at(-1) as keyof typeof UNITS];

export type { Line };

type Loaded<T> = { data?: T; error?: string; again: () => void };

const json = (response: Response) => response.json();
const same = <T,>(raw: T) => raw;
// VictoriaLogs answers a query with one JSON object per line
const lines = (text: string) =>
  text
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Line);

// asks `path` when it changes and on `again`, keeping the last answer meanwhile. with `topics` the server also
// sends the answer again whenever one fires, `parse` turning what it pushes into the answer
function useAsked<T, Raw>(
  path: string,
  read: (response: Response) => Promise<Raw>,
  parse: (raw: Raw) => T,
  topics?: string[] | false,
) {
  const [loaded, setLoaded] = useState<{ data?: T; error?: string }>({});
  const [asked, setAsked] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `asked` only says to ask again
  useEffect(() => {
    let shown = true;
    const ask = async () => {
      const response = await fetch(path);
      if (!response.ok)
        throw new Error((await response.text()).slice(0, 300) || response.statusText);
      return parse(await read(response));
    };
    ask().then(
      (data) => shown && setLoaded({ data }),
      (error: Error) => shown && setLoaded((last) => ({ ...last, error: error.message })),
    );
    return () => {
      shown = false;
    };
  }, [path, read, parse, asked]);
  const data = useLiveData<Raw, T | undefined>(topics && { path, topics }, loaded.data, parse);
  return { data, error: loaded.error, again: () => setAsked((times) => times + 1) } as Loaded<T>;
}

export const useAdmin = <What extends keyof Asked>(
  what: What,
  query = "",
  topics?: string[] | false,
) =>
  useAsked<Asked[What], Asked[What]>(
    `/api/admin/${what}${query && `?${query}`}`,
    json,
    same,
    topics,
  );

const readLines = async (response: Response) => response.text();

export const useLogs = (query: string, limit = 5000, topics?: string[] | false) =>
  useAsked(
    `/api/admin/logs/query?${new URLSearchParams({ query, limit: String(limit) })}`,
    readLines,
    lines,
    topics,
  );

export const quoted = (value: string) => JSON.stringify(value);
export const perStep = (range: Range, filter: string, stats: string, by: readonly string[] = []) =>
  `_time:${range} ${filter} | stats by (${[`_time:${STEP[range]}`, ...by].join(", ")}) ${stats}`;

// `stats by (_time:step)` skips empty steps, so every step is listed to draw them as zeros
export function buckets(range: Range) {
  const step = span(STEP[range]);
  const last = Math.floor(Date.now() / step) * step;
  return Array.from(
    { length: span(range) / step },
    (_, at) => last - (span(range) / step - 1 - at) * step,
  );
}
export const timed = (range: Range, rows: Line[] = []) => {
  const found = new Map(rows.map((row) => [Date.parse(row._time!), row]));
  return buckets(range).map((time) => ({ time, row: found.get(time) }));
};

export function Failed({ error }: { error?: string }) {
  return error ? <p className="warning">{error}</p> : null;
}

export const when = (time: string | number) =>
  time ? new Date(time).toLocaleString("en-US", { hourCycle: "h23" }) : "never";
export function ago(time: string | number) {
  const passed = Date.now() - new Date(time).getTime();
  if (passed < 3_600_000) return `${Math.max(1, Math.round(passed / 60_000))} min ago`;
  if (passed < 172_800_000) return `${Math.round(passed / 3_600_000)} h ago`;
  return `${Math.round(passed / 86_400_000)} d ago`;
}
export const searching = (q: string) => ({ tab: "logs" as const, q });
export const size = (bytes: number) =>
  bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${(bytes / 1e6).toFixed(1)} MB`;
export const tag = (player: { name: string; number: number }) =>
  `${player.name}#${tagNumber(player.number)}`;
export const dated = (day: string | number) =>
  new Date(day).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const clocked = (range: Range, time: number) =>
  new Date(time).toLocaleString(
    "en-US",
    span(range) > 86_400_000
      ? { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
      : { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  );
export const chartName = (song: string, level: string) =>
  `${catalogSong(song)?.title ?? song} ${level}`;

// rows over twice the range, split into now and before: both totals and the recent values to draw
export function halves<Row>(rows: Row[], of: (row: Row) => number) {
  const values = rows.map(of);
  const half = values.length / 2;
  return {
    now: sum(values.slice(half)),
    was: sum(values.slice(0, half)),
    trend: values.slice(half),
  };
}

export function Panel({
  title,
  side,
  children,
}: {
  title: string;
  side?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">{title}</h2>
        {side}
      </div>
      {children}
    </section>
  );
}

export function Tile({
  label,
  value,
  of,
  change = of && [of.now, of.was],
  better,
  trend = of?.trend,
}: {
  label: string;
  value?: ReactNode;
  // the shape `halves` returns: shows now, against was, with the trend
  of?: { now: number; was: number; trend: number[] };
  change?: [now: number, was: number];
  better?: "more" | "less";
  trend?: number[];
}) {
  value ??= of?.now;
  const [now, was] = change ?? [0, 0];
  const moved = was > 0 ? (now - was) / was : 0;
  const good = better && moved !== 0 && moved > 0 === (better === "more");
  return (
    <div className="tile">
      <p className="tile-value">
        {typeof value === "number" ? value.toLocaleString("en") : value}
        {was > 0 && (
          <small
            className={better && moved !== 0 ? (good ? "good" : "bad") : undefined}
            title="Against the same time before"
          >
            {moved > 0 ? "+" : ""}
            {Math.abs(moved) < 0.1 ? (moved * 100).toFixed(1) : Math.round(moved * 100)}%
          </small>
        )}
      </p>
      <span className="tile-label">{label}</span>
      {trend && <Spark values={trend} />}
    </div>
  );
}

export function Tiles({ children }: { children: ReactNode }) {
  return <div className="tiles">{children}</div>;
}

type Searched = v.InferOutput<typeof Search>;
type Name = keyof Searched;

export function Choice<Of extends Name>({
  options,
  chosen,
  name,
  label,
}: {
  options: readonly NonNullable<Searched[Of]>[];
  chosen: Searched[Of];
  name: Of;
  label: string;
}) {
  return (
    <Group label={label}>
      {options.map((option) => (
        <Link
          key={option}
          to="/admin"
          search={(search) => ({ ...search, [name]: option })}
          className="seg-option"
          aria-pressed={option === chosen}
        >
          {option}
        </Link>
      ))}
    </Group>
  );
}

export function Pick({
  name,
  label,
  options,
  any = "Any",
}: {
  name: Name;
  label: string;
  options: readonly (string | [value: string, shown: string])[];
  any?: string;
}) {
  const chosen = String(route.useSearch()[name] ?? "");
  const navigate = route.useNavigate();
  const listed = options.map((option) => (typeof option === "string" ? [option, option] : option));
  return (
    <label className="admin-pick">
      <span>{label}</span>
      <select
        className="field"
        value={chosen}
        onChange={(event) =>
          void navigate({
            search: (search) => ({ ...search, [name]: event.target.value || undefined }),
          })
        }
      >
        <option value="">{any}</option>
        {/* keeps the chosen value listed even when no row has it any more */}
        {chosen && !listed.some(([value]) => value === chosen) && <option>{chosen}</option>}
        {listed.map(([value, shown]) => (
          <option key={value} value={value}>
            {shown}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Narrow({ field, value, away }: { field: string; value: string; away?: boolean }) {
  const word = `${away ? "-" : ""}${field}:=${quoted(value)}`;
  return (
    <Link
      to="/admin"
      search={(search) => ({ ...search, q: `${search.q ?? ""} ${word}`.trim() })}
      title={away ? "Leave these out" : "Only these"}
      aria-label={`${away ? "Leave out" : "Only"} ${field} ${value}`}
    >
      {away ? "−" : "+"}
    </Link>
  );
}

export function Common({
  fields,
  rows,
}: {
  fields: readonly (readonly [string, string])[];
  rows?: Line[];
}) {
  return fields.map(([field, label]) => {
    const values = (rows ?? []).filter((row) => row.field_name === field);
    return (
      values.length > 0 && (
        <div key={field} className="admin-common">
          <h3>{label}</h3>
          <ul>
            {values.map((row) => (
              <li key={row.field_value}>
                <span title={row.field_value}>{row.field_value}</span>
                <b>{Number(row.hits).toLocaleString("en")}</b>
                <Narrow field={field} value={row.field_value!} />
                <Narrow field={field} value={row.field_value!} away />
              </li>
            ))}
          </ul>
        </div>
      )
    );
  });
}

export function Ask({
  name,
  label,
  placeholder,
  offers,
}: {
  name: "q" | "find" | "replay" | "player";
  label: string;
  placeholder: string;
  offers?: string[];
}) {
  const value = route.useSearch()[name] ?? "";
  const navigate = route.useNavigate();
  return (
    <form
      className="admin-search"
      onSubmit={(event) => {
        event.preventDefault();
        const typed = String(new FormData(event.currentTarget).get(name)).trim();
        void navigate({ search: (search) => ({ ...search, [name]: typed || undefined }) });
      }}
    >
      <input
        key={value}
        className="field"
        name={name}
        defaultValue={value}
        aria-label={label}
        placeholder={placeholder}
        list={offers && `offers-${name}`}
        autoComplete="off"
      />
      {offers && (
        <datalist id={`offers-${name}`}>
          {offers.map((offer) => (
            <option key={offer} value={offer} />
          ))}
        </datalist>
      )}
      <button type="submit" className="btn">
        Search
      </button>
    </form>
  );
}

export const Player = ({ id, children }: { id: string; children: ReactNode }) => (
  <Link to="/admin" search={{ tab: "tools", find: id }}>
    {children}
  </Link>
);

export const Chip = ({ kind, children }: { kind?: string; children: ReactNode }) => (
  <span className={kind ? `chip ${kind}` : "chip"}>{children}</span>
);

// a punished player shows as that, whatever listing they chose
export const Listing = ({ of }: { of: { unlisted: boolean; punished: PunishmentKind | null } }) =>
  of.punished === "ban" ? (
    <Chip kind="bad">Banned</Chip>
  ) : of.punished === "shadow" ? (
    <Chip kind="banned">Shadow Banned</Chip>
  ) : (
    of.unlisted && <Chip>Unlisted</Chip>
  );

type Value = string | number;
// `of` sorts the column and is shown unless `show` is given
export type Column<Row> = {
  name: string;
  of: (row: Row) => Value;
  show?: (row: Row) => ReactNode;
};

const compare = (a: Value, b: Value) =>
  typeof a === "number" && typeof b === "number"
    ? a - b
    : String(a).localeCompare(String(b), "en", { numeric: true });

// `by` is the first sort (rows keep their order without it), `first` how many rows show before "more"
// `more` is what a pressed row opens under it, rows are then told apart by `id`
export function Table<Row>({
  columns,
  rows,
  by,
  first = 50,
  id,
  more,
  empty = "Nothing to list.",
}: {
  columns: Column<Row>[];
  rows: Row[];
  by?: [column: number, down: boolean];
  first?: number;
  id?: (row: Row) => string;
  more?: (row: Row) => ReactNode;
  empty?: string;
}) {
  const [sort, setSort] = useState(by);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string>();
  const sorted = sort
    ? [...rows].sort(
        (a, b) => compare(columns[sort[0]]!.of(a), columns[sort[0]]!.of(b)) * (sort[1] ? -1 : 1),
      )
    : rows;
  const press = (column: number) =>
    setSort(
      sort?.[0] === column
        ? [column, !sort[1]]
        : [column, rows.length > 0 && typeof columns[column]!.of(rows[0]!) === "number"],
    );
  if (!rows.length) return <p className="meta">{empty}</p>;
  return (
    <div className="chart-stats-scroll">
      <table className="song-diff-table admin-table">
        <thead>
          <tr>
            {columns.map(({ name }, column) => (
              <th
                key={name}
                scope="col"
                aria-sort={
                  sort?.[0] === column ? (sort[1] ? "descending" : "ascending") : undefined
                }
              >
                {name && (
                  <button type="button" onClick={() => press(column)}>
                    {name}
                  </button>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(all ? sorted : sorted.slice(0, first)).map((row, at) => {
            const key = id?.(row) ?? String(at);
            const cells = columns.map(({ name, of, show }) => {
              const value = show ? show(row) : of(row);
              return (
                <td key={name} className={typeof value === "number" ? "num" : undefined}>
                  {typeof value === "number" ? value.toLocaleString("en") : value}
                </td>
              );
            });
            if (!more) return <tr key={key}>{cells}</tr>;
            return [
              <tr
                key={key}
                className="opens"
                aria-expanded={open === key}
                onClick={() => setOpen(open === key ? undefined : key)}
              >
                {cells}
              </tr>,
              open === key && (
                <tr key={`${key} more`} className="opened">
                  <td colSpan={columns.length}>{more(row)}</td>
                </tr>
              ),
            ];
          })}
        </tbody>
      </table>
      {!all && rows.length > first && (
        <button type="button" className="btn btn-ghost admin-all" onClick={() => setAll(true)}>
          Show all {rows.length.toLocaleString("en")}
        </button>
      )}
    </div>
  );
}

export function Act({
  what,
  text = "",
  sure,
  then,
  ghost,
  children,
}: {
  what: string;
  text?: string;
  // confirmation asked first, for what can't be undone
  sure?: string;
  then?: () => void;
  ghost?: boolean;
  children: string;
}) {
  const [said, setSaid] = useState("");
  const act = async () => {
    if (sure && !confirm(sure)) return;
    const response = await fetch(`/api/admin/${what}`, { method: "POST", body: text });
    setSaid(response.ok ? "Done" : `Refused with ${response.status}`);
    if (response.ok) then?.();
  };
  return (
    <span className="admin-act">
      <button
        type="button"
        className={ghost ? "btn btn-ghost" : "btn"}
        onClick={() => void act().catch((error: Error) => setSaid(error.message))}
      >
        {children}
      </button>
      <span role="status" className="meta">
        {said}
      </span>
    </span>
  );
}
