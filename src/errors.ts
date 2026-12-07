// drops what differs for the same error on two devices: the folders of its files and the ids in it
export const shape = (text: string) =>
  text
    .replace(/(^|[\s'"(])(?:\/[^\s/:'"]+){2,}\//g, "$1…/")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22}/gi, "…");

export const newer = (version: string, than: string) =>
  version.localeCompare(than, "en", { numeric: true }) > 0;

// a Phigros++ error is back when a later release has it, a site error when another build has it after the fix
export const isBack = (
  source: string,
  mark: { version: string; at: number },
  version: string,
  at: number,
) => (source === "game" ? newer(version, mark.version) : version !== mark.version && at > mark.at);

export type Line = Record<string, string>;
export type State = "new" | "back" | "read" | "fixed";
// a row of error_marks (server/schema.ts)
export interface Mark {
  source: string;
  message: string;
  state: string;
  version: string;
  at: number;
  by: string;
}

// an error marked fixed (error_marks in server/schema.ts) hides until a later release or build has it again
// `by` tells errors apart, `where` says where they happen and starts with the version (site build or Phigros++)
export const SOURCES = {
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
export type Source = keyof typeof SOURCES;
export const NAMES = Object.keys(SOURCES) as Source[];
// what a query counts of each error per place, read by issuesOf
export const COUNTS = "count() n, min(_time) first, max(_time) last";

// a failed request has no message of its own
export const said = (row: Line) =>
  row._msg === "http"
    ? `${row.status} on ${row.route}`
    : [row._msg?.endsWith(".error") ? "" : row._msg, row.error || row.message]
        .filter(Boolean)
        .join(": ");

export interface Issue {
  source: Source;
  message: string;
  state: State;
  mark?: Mark;
  n: number;
  first: number;
  last: number;
  trend: number[];
  versions: Map<string, { first: number; last: number }>;
  // the LogsQL filters of the `by` values that make up this error
  lines: Set<string>;
}

export const linesOf = (issue: Issue, narrowed = "") =>
  `${SOURCES[issue.source].picked} (${[...issue.lines].slice(0, 20).join(" or ")})${narrowed}`;

// "fixed in next" means after the latest release, or after a newer version that already has the error
export const nextOf = (source: string, latest: string, versions: string[], build: string) =>
  source === "game" ? [latest, ...versions].reduce((a, b) => (newer(b, a) ? b : a)) : build;

// the errors told by rows counted per `by` and `where` of their source, each in the state its mark gives it
// `times` are the columns of the trend, found by a row's `_time`
export function issuesOf(
  found: { from: Source; row: Line }[],
  marks: Mark[] = [],
  times: number[] = [],
): Issue[] {
  const column = new Map(times.map((time, at) => [time, at]));
  const issues = new Map<string, Issue>();
  for (const { from, row } of found) {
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
    if (times.length) issue.trend[column.get(Date.parse(row._time!)) ?? 0]! += n;
    issue.lines.add(
      `(${SOURCES[from].by.map((field) => `${field}:=${JSON.stringify(row[field] ?? "")}`).join(" ")})`,
    );
    issues.set(key, issue);
  }
  for (const issue of issues.values()) {
    const mark = marks.find(
      (each) => each.source === issue.source && each.message === issue.message,
    );
    if (!mark) continue;
    issue.mark = mark;
    const back = [...issue.versions].some(([version, seen]) =>
      isBack(issue.source, mark, version, seen.first),
    );
    issue.state = mark.state === "read" ? "read" : back ? "back" : "fixed";
  }
  return [...issues.values()];
}
