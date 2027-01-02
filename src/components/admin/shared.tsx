import { getRouteApi } from "@tanstack/react-router";
import {
  Alert,
  Button,
  cx,
  Input,
  LongTable,
  Plate,
  Sparkline,
  Stat,
  StatLabel,
  Stats,
  StatValue,
  TableCell,
  TableHeader,
  TableRow,
  TableSort,
  Tabs,
} from "judgeline";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import * as v from "valibot";
import type { Asked } from "../../admin";
import { catalogSong } from "../../catalog";
import type { Line } from "../../errors";
import { useLiveData } from "../../live";
import { tagNumber } from "../../plays";
import type { PunishmentKind } from "../../punishments";
import { ToButton, ToTab, ToText } from "../links";
import { percent, sum } from "../plots";
import { Note, Scroll, Select } from "../primitives";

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
  return error ? <Alert className="mb-3">{error}</Alert> : null;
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

/** Panels side by side where there's room. */
export function Beside({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cx(
        "grid grid-cols-[repeat(auto-fit,minmax(min(24rem,100%),1fr))] items-start gap-4",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** What is in common at the side of what was found. */
export const ASIDE = "grid grid-cols-1 items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]";

/** What narrows a tab, over everything it narrows. */
export function Filters({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 has-[select]:items-end *:[form]:min-w-72 *:[form]:flex-1">
      {children}
    </div>
  );
}

/** Links, buttons and facts of one thing. */
export function Acts({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cx(
        "flex flex-wrap items-center gap-x-4.5 gap-y-2 text-dim wrap-anywhere",
        className,
      )}
    />
  );
}

/** Text as it was written. Upright: a stack is tall, and a slanted plate would leave its box. */
export function Written({ children }: { children: ReactNode }) {
  return (
    <pre className="whitespace-pre-wrap bg-black/45 px-3.5 py-2.5 font-sans text-sm wrap-anywhere">
      {children}
    </pre>
  );
}

/** A long text of a row, cut at what the table can give it. */
export function Cut({ children }: { children: string }) {
  return (
    <span className="inline-block max-w-[min(28rem,40vw)] truncate align-bottom" title={children}>
      {children}
    </span>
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
  const good = moved > 0 === (better === "more");
  return (
    <Stat className="min-w-34 justify-end plate-glass py-2">
      <StatLabel className="text-dim text-sm">
        {label}
        {trend && <Sparkline values={trend} className="mt-1 w-full" />}
      </StatLabel>
      <StatValue className="whitespace-nowrap text-2xl">
        {typeof value === "number" ? value.toLocaleString("en") : value}
        {was > 0 && (
          <small
            className={cx(
              "ms-2 text-sm",
              better && moved !== 0 ? (good ? "text-green" : "text-red") : "text-dim",
            )}
            title="Against the same time before"
          >
            {moved > 0 ? "+" : ""}
            {Math.abs(moved) < 0.1 ? (moved * 100).toFixed(1) : Math.round(moved * 100)}%
          </small>
        )}
      </StatValue>
    </Stat>
  );
}

export function Tiles({ children }: { children: ReactNode }) {
  return <Stats className="gap-3 px-3">{children}</Stats>;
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
    <Tabs aria-label={label} className="mx-1.5 my-0 min-h-9 px-0">
      {options.map((option) => (
        <ToTab
          key={option}
          to="/admin"
          search={(search) => ({ ...search, [name]: option })}
          className="my-0 min-h-9 min-w-12 px-3 text-base current:text-base!"
          current={option === chosen}
        >
          {option}
        </ToTab>
      ))}
    </Tabs>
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
    <Select
      label={label}
      look="box"
      className="grid max-w-full gap-1 *:last:w-44"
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
    </Select>
  );
}

// narrows the search to a value, or away from it
export function Narrow({ field, value, away }: { field: string; value: string; away?: boolean }) {
  const word = `${away ? "-" : ""}${field}:=${quoted(value)}`;
  return (
    <ToButton
      look="glass"
      to="/admin"
      search={(search) => ({ ...search, q: `${search.q ?? ""} ${word}`.trim() })}
      className="min-h-6 w-7 px-0 py-0 text-dim pointer-coarse:min-h-9 pointer-coarse:w-9"
      title={away ? "Leave these out" : "Only these"}
      aria-label={`${away ? "Leave out" : "Only"} ${field} ${value}`}
    >
      {away ? "−" : "+"}
    </ToButton>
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
        <div key={field} className="not-first:mt-3.5">
          <h3 className="mb-1 text-dim text-sm">{label}</h3>
          <ul>
            {values.map((row) => (
              <li key={row.field_value} className="flex items-center gap-1.5 py-px">
                <span className="min-w-0 flex-1 truncate" title={row.field_value}>
                  {row.field_value}
                </span>
                <b className="font-normal text-dim">{Number(row.hits).toLocaleString("en")}</b>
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
      className="flex gap-3 pe-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        const typed = String(new FormData(event.currentTarget).get(name)).trim();
        void navigate({ search: (search) => ({ ...search, [name]: typed || undefined }) });
      }}
    >
      <Input
        key={value}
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
      <Button type="submit">Search</Button>
    </form>
  );
}

export const Player = ({ id, children }: { id: string; children: ReactNode }) => (
  <ToText to="/admin" search={{ tab: "tools", find: id }}>
    {children}
  </ToText>
);

const CHIPS = {
  plain: "plate-line",
  good: "plate-ez",
  bad: "plate-in",
  new: "plate-white text-ink",
  banned: "plate-gold text-ink",
};
export type Kind = keyof typeof CHIPS;

export const Chip = ({ kind = "plain", children }: { kind?: Kind; children: ReactNode }) => (
  <Plate className={cx("min-w-0 whitespace-nowrap", CHIPS[kind])}>{children}</Plate>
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
// `fit` never scrolls: the first column has what its numbers leave, cut short
export function Table<Row>({
  label,
  columns,
  rows,
  by,
  first = 50,
  id,
  more,
  fit,
  empty = "Nothing to list.",
}: {
  label: string;
  columns: Column<Row>[];
  rows: Row[];
  by?: [column: number, down: boolean];
  first?: number;
  id?: (row: Row) => string;
  more?: (row: Row) => ReactNode;
  fit?: boolean;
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
  if (!rows.length) return <Note>{empty}</Note>;
  return (
    <>
      <Scroll aria-label={label} className="@container">
        <LongTable className={cx("border-spacing-y-0.5", fit && "table-fixed")}>
          <thead>
            <TableRow>
              {columns.map(({ name }, column) => (
                <TableHeader
                  key={name}
                  sort={sort?.[0] === column ? (sort[1] ? "descending" : "ascending") : undefined}
                  className={cx("whitespace-nowrap px-3.5 py-1", fit && column > 0 && "w-24")}
                >
                  {name && <TableSort onClick={() => press(column)}>{name}</TableSort>}
                </TableHeader>
              ))}
            </TableRow>
          </thead>
          <tbody>
            {(all ? sorted : sorted.slice(0, first)).map((row, at) => {
              const key = id?.(row) ?? String(at);
              const cells = columns.map(({ name, of, show }, column) => {
                const value = show ? show(row) : of(row);
                return (
                  <TableCell
                    key={name}
                    className={cx(
                      "h-9 whitespace-nowrap px-3.5",
                      fit && column === 0 && "*:max-w-full *:truncate *:align-bottom",
                    )}
                  >
                    {typeof value === "number" ? value.toLocaleString("en") : value}
                  </TableCell>
                );
              });
              if (!more) return <TableRow key={key}>{cells}</TableRow>;
              return [
                <TableRow
                  key={key}
                  className="cursor-pointer hover:*:bg-white/15 aria-expanded:*:bg-white/20"
                  aria-expanded={open === key}
                  onClick={() => setOpen(open === key ? undefined : key)}
                >
                  {cells}
                </TableRow>,
                open === key && (
                  <tr key={`${key} more`}>
                    <td colSpan={columns.length} className="bg-black/30 p-4">
                      {/* as wide as what shows of the table, and stays there when it scrolls */}
                      <div className="sticky start-4 w-[calc(100cqw-2rem)]">{more(row)}</div>
                    </td>
                  </tr>
                ),
              ];
            })}
          </tbody>
        </LongTable>
      </Scroll>
      {!all && rows.length > first && (
        <Button look="glass" className="ms-1 mt-3" onClick={() => setAll(true)}>
          Show all {rows.length.toLocaleString("en")}
        </Button>
      )}
    </>
  );
}

/** A button, and how what it did went. */
export function Done({
  said,
  ...props
}: { said: string } & Pick<ComponentProps<typeof Button>, "look" | "onClick" | "children">) {
  return (
    <span className="inline-flex items-center gap-3">
      <Button {...props} />
      <span role="status" className="text-dim text-sm empty:hidden">
        {said}
      </span>
    </span>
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
    <Done
      said={said}
      look={ghost ? "glass" : "white"}
      onClick={() => void act().catch((error: Error) => setSaid(error.message))}
    >
      {children}
    </Done>
  );
}
