import { getRouteApi } from "@tanstack/react-router";
import { Sparkline } from "judgeline";
import { useState } from "react";
import {
  COUNTS,
  type Issue,
  issuesOf,
  linesOf,
  NAMES,
  nextOf,
  SOURCES,
  type Source,
  type State,
} from "../../errors";
import { ToText } from "../links";
import { Columns, INKS, Shares } from "../plots";
import { Note, Section } from "../primitives";
import {
  Act,
  Acts,
  ASIDE,
  Ask,
  ago,
  buckets,
  Chip,
  Choice,
  Common,
  Cut,
  clocked,
  Done,
  Failed,
  Filters,
  type Kind,
  Pick,
  perStep,
  RANGES,
  route,
  searching,
  sum,
  Table,
  Tile,
  Tiles,
  useAdmin,
  useLogs,
  Written,
  when,
} from "./shared";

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
const STATES: Record<State, string> = { new: "New", back: "Back", read: "Read", fixed: "Fixed" };
const KINDS: Record<State, Kind> = { new: "new", back: "bad", read: "plain", fixed: "good" };

const markOf = (issue: Issue, state: string, version: string) =>
  JSON.stringify({ source: issue.source, message: issue.message, state, version });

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
    <div className="grid grid-cols-1 gap-3">
      <p className="text-lg wrap-anywhere">{issue.message}</p>
      <Acts>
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
        <ToText
          to="/admin"
          search={(search) => ({ ...searching(linesOf(issue, narrowed)), range: search.range })}
        >
          Its lines
        </ToText>
      </Acts>
      {issue.mark && (
        <Note>
          {issue.mark.state === "read" ? "Read" : `Said fixed after ${issue.mark.version}`} by{" "}
          {issue.mark.by} on {when(issue.mark.at)}
          {issue.state === "back" && ", and seen since in a later version"}.
        </Note>
      )}
      <Failed error={last.error ?? counts.error} />
      {line?.stack && <Written>{line.stack}</Written>}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(16rem,100%),1fr))] gap-x-6 gap-y-4">
        {[...where, ...counted].map((field) => {
          const rows = (counts.data ?? []).filter((row) => row.field_name === field);
          return (
            rows.length > 0 && (
              <div key={field}>
                <h3 className="mb-1 text-dim text-sm first-letter:uppercase">
                  {LABELS[field] ?? field}
                </h3>
                <Shares rows={rows.map((row) => [row.field_value, Number(row.hits)])} />
              </div>
            )
          );
        })}
      </div>
    </div>
  );
}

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
    <Done
      said={said}
      look="glass"
      onClick={() => void markAll().catch((error: Error) => setSaid(error.message))}
    >
      Mark all as read
    </Done>
  );
}

export function ErrorsTab() {
  const search = route.useSearch();
  const { range = "7d", source, state, q = "" } = search;
  const { build } = route.useLoaderData();
  const { phigrospp } = getRouteApi("__root__").useLoaderData();
  const marks = useAdmin("marks");
  const narrowed = q.trim() ? ` (${q.trim()})` : "";
  const picked = (source ? [source] : NAMES).map((from) => SOURCES[from].picked);
  const common = useLogs(`_time:${range} (${picked.join(" or ")})${narrowed} | facets 6`);
  // counts of each error per time column and place, everything else is derived from these
  const told = (from: Source) => {
    const { picked, by, where } = SOURCES[from];
    return perStep(range, picked + narrowed, COUNTS, [...by, ...where]);
  };
  const versionOf = (issue: Issue) =>
    nextOf(issue.source, phigrospp ?? "", [...issue.versions.keys()], build);
  const found = {
    server: useLogs(told("server")),
    page: useLogs(told("page")),
    game: useLogs(told("game")),
  };
  const times = buckets(range);
  const all = NAMES.flatMap((from) => (found[from].data ?? []).map((row) => ({ from, row })));
  const kept = all.filter(
    ({ from, row }) =>
      (!source || from === source) &&
      WHERE.every(([field]) => !search[field] || row[field] === search[field]),
  );
  const listed = issuesOf(kept, marks.data, times);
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
      <Filters>
        <Choice options={RANGES} chosen={range} name="range" label="Time" />
      </Filters>
      <Filters>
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
      </Filters>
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
      <Section title="Errors Over Time">
        <Columns
          series={NAMES.map((from, n) => ({
            name: SOURCES[from].name,
            values: times.map((_, at) =>
              sum(listed.filter((issue) => issue.source === from).map((issue) => issue.trend[at]!)),
            ),
            ink: INKS[n + 1],
          }))}
          at={(index) => clocked(range, times[index]!)}
          label={`Errors over ${range} by where they come from`}
        />
      </Section>
      <div className={ASIDE}>
        <Section title="In Common">
          <Common fields={COMMON} rows={common.data} />
        </Section>
        <Section
          title="Errors"
          note={<>{shown.length} kinds of error</>}
          end={
            unread.length > 0 && (
              <MarkAll
                marks={unread.map((issue) => markOf(issue, "read", versionOf(issue)))}
                then={marks.again}
              />
            )
          }
        >
          <Table
            label="Errors"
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
                show: (issue) => <Cut>{issue.message}</Cut>,
              },
              {
                name: "Over time",
                of: (issue) => sum(issue.trend.slice(-Math.ceil(issue.trend.length / 4))),
                show: (issue) => <Sparkline values={issue.trend} className="text-white/70" />,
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
        </Section>
      </div>
    </>
  );
}
