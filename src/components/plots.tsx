import {
  cx,
  Graph,
  GraphBar,
  GraphBars,
  GraphKey,
  GraphLabels,
  GraphLegend,
  GraphLine,
  GraphPart,
  GraphRule,
  GraphTip,
  ticksOf,
} from "judgeline";
import { type ReactNode, useState } from "react";

// plots drawn only by /admin
// an ink is a plate-* class, whose color the lines, the columns and the keys all take
// a lone series is white like the RKS line, several take INKS in order

type Series = { name: string; values: number[]; ink?: string };
export type Part = { name: string; value: number; ink?: string };

export const WARN = "plate-[#c4951a]";
export const GOOD = "plate-[#3fae64]";
export const BAD = "plate-[#e0554d]";
// checked together on the dark panels for color blind readers
export const INKS = [
  "plate-white",
  "plate-[#4aa3e6]",
  WARN,
  "plate-[#e5649f]",
  "plate-[#9478ee]",
  GOOD,
];
const inkOf = (of: { ink?: string }, at: number) => of.ink ?? INKS[at % INKS.length]!;
const width = (value: number, high: number) => ({ width: `${(100 * value) / high}%` });
export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const count = (value: number) => value.toLocaleString("en", { maximumFractionDigits: 1 });
export const percent = (part: number, whole: number, digits = 0) =>
  `${((100 * part) / Math.max(1, whole)).toFixed(digits)}%`;

type Plot = {
  series: Series[];
  at: (index: number) => string;
  label: string;
  unit?: (value: number) => string;
  names?: boolean;
};

// the scale, what is drawn on it, what the pointer reads and what each color is
function Plotted({
  series,
  at,
  label,
  unit = count,
  names,
  highest,
  children,
}: Plot & { highest: number; children: ReactNode }) {
  const ticks = ticksOf(0, Math.max(1, highest), 2);
  const length = series[0]!.values.length;
  return (
    // the number of the highest rule is over the graph
    <figure className="pt-4">
      <Graph aria-label={label} high={ticks.at(-1)!} count={length}>
        {ticks.slice(1).map((tick) => (
          <GraphRule key={tick} value={tick}>
            {unit(tick)}
          </GraphRule>
        ))}
        {children}
        <GraphTip className="whitespace-nowrap">
          {(index) => (
            <>
              <p className="text-dim">{at(index)}</p>
              <ul>
                {series.map((each, n) => (
                  <GraphKey key={each.name} className={inkOf(each, n)}>
                    <b className="font-medium">{unit(each.values[index]!)}</b> {each.name}
                  </GraphKey>
                ))}
              </ul>
            </>
          )}
        </GraphTip>
      </Graph>
      {names ? (
        <GraphLabels>
          {series[0]!.values.map((_, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a column is its place
            <span key={index}>{at(index)}</span>
          ))}
        </GraphLabels>
      ) : (
        <GraphLabels className="text-start *:last:text-end">
          <span>{at(0)}</span>
          <span>{at(length - 1)}</span>
        </GraphLabels>
      )}
      {series.length > 1 && (
        <GraphLegend>
          {series.map((each, n) => (
            <GraphKey key={each.name} className={inkOf(each, n)}>
              {each.name}
            </GraphKey>
          ))}
        </GraphLegend>
      )}
    </figure>
  );
}

export function Trend(plot: Plot) {
  const { series } = plot;
  return (
    <Plotted {...plot} highest={Math.max(...series.flatMap((each) => each.values))}>
      {series.map((each, n) => (
        <GraphLine
          key={each.name}
          values={each.values}
          area={series.length === 1}
          className={cx(inkOf(each, n), "text-(--plate)")}
        />
      ))}
    </Plotted>
  );
}

export function Columns(plot: Plot) {
  const { series } = plot;
  const totals = series[0]!.values.map((_, index) =>
    sum(series.map((each) => each.values[index]!)),
  );
  return (
    <Plotted {...plot} highest={Math.max(...totals)}>
      <GraphBars>
        {totals.map((_, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a column is its place
          <GraphBar key={index}>
            {series.map(
              (each, n) =>
                each.values[index]! > 0 && (
                  <GraphPart
                    key={each.name}
                    value={each.values[index]!}
                    className={cx(inkOf(each, n), "bg-(--plate)")}
                  />
                ),
            )}
          </GraphBar>
        ))}
      </GraphBars>
    </Plotted>
  );
}

/** A bar as long as a value's share of the highest. */
export function Fill({
  value,
  high,
  className,
}: {
  value: number;
  high: number;
  className?: string;
}) {
  return (
    <span className={cx("slanted h-2 bg-fill", className)}>
      <span className="block h-full bg-white" style={width(value, high)} />
    </span>
  );
}

/** A number over such a bar. */
export function Filled({
  value,
  high,
  className,
  children,
}: {
  value: number;
  high: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={cx("relative isolate px-1.5", className)}>
      <span className="absolute inset-y-0 start-0 -z-1 bg-white/20" style={width(value, high)} />
      {children}
    </span>
  );
}

export type Step = { name: string; value: number; parts?: Part[] };

export function Steps({ steps, unit }: { steps: Step[]; unit: string }) {
  const high = Math.max(1, ...steps.map((step) => step.value));
  return (
    <ol className="grid grid-cols-[minmax(3rem,1fr)_max-content_max-content] items-center gap-x-4 gap-y-2 md:grid-cols-[minmax(0,max-content)_minmax(5rem,1fr)_max-content_max-content]">
      {steps.map((step, at) => {
        const above = steps[at - 1]?.value;
        const parts = (step.parts ?? []).filter((part) => part.value > 0);
        return (
          <li key={step.name} className="contents">
            <span className="max-md:col-span-full max-md:-mb-1.5 md:col-start-1">{step.name}</span>
            <div
              className="slanted mx-auto flex h-7 min-w-1.5 gap-0.5"
              style={width(step.value, high)}
            >
              {parts.length > 1 ? (
                parts.map((part, n) => (
                  <i
                    key={part.name}
                    className={cx(inkOf(part, n + 1), "basis-0 bg-(--plate)")}
                    style={{ flexGrow: part.value }}
                  />
                ))
              ) : (
                <i className="flex-1 bg-white" />
              )}
            </div>
            <b className="text-end font-normal text-lg">{count(step.value)}</b>
            <small className="text-dim text-sm">
              {above ? `${percent(step.value, above)} of the step above` : unit}
            </small>
            {parts.length > 1 && (
              <GraphLegend className="mt-0 max-md:col-span-full md:col-start-2 md:justify-center">
                {parts.map((part, n) => (
                  <GraphKey key={part.name} className={inkOf(part, n + 1)}>
                    {part.name} <b className="font-normal text-white">{count(part.value)}</b>
                  </GraphKey>
                ))}
              </GraphLegend>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Key({
  parts,
  unit = count,
  read,
  onRead,
}: {
  parts: Part[];
  unit?: (value: number) => string;
  read?: number;
  onRead?: (at?: number) => void;
}) {
  const whole = sum(parts.map((part) => part.value));
  return (
    <ul className="grid min-w-44 flex-1 grid-cols-[max-content_minmax(0,1fr)_max-content_max-content] gap-x-3">
      {parts.map((part, at) => (
        <li
          key={part.name}
          className={cx(
            "col-span-full grid grid-cols-subgrid items-center px-1 before:slanted before:size-2.5 before:bg-(--plate)",
            inkOf(part, at),
            read === at && "bg-white/10",
          )}
          onPointerEnter={() => onRead?.(at)}
          onPointerLeave={() => onRead?.()}
        >
          <span className="truncate">{part.name}</span>
          <b className="text-end font-normal">{unit(part.value)}</b>
          <small className="text-end text-dim text-sm">{percent(part.value, whole)}</small>
        </li>
      ))}
    </ul>
  );
}

export function Ring({ parts, label, unit }: { parts: Part[]; label: string; unit: string }) {
  const [read, setRead] = useState<number>();
  const whole = Math.max(1, sum(parts.map((part) => part.value)));
  // the circle is 100 long, so an arc is its percent less the gap before the next part
  const arcs = parts.map((part, at) => ({
    from: (sum(parts.slice(0, at).map((before) => before.value)) / whole) * 100,
    size: Math.max(0, (part.value / whole) * 100 - 0.8),
  }));
  return (
    <figure className="flex flex-wrap items-center gap-x-6 gap-y-4">
      <div className="relative w-36 shrink-0">
        <svg viewBox="0 0 42 42" role="img" aria-label={label}>
          {parts.map((part, at) => (
            <circle
              key={part.name}
              className={cx(
                "fill-none stroke-(--plate) transition-[stroke-width]",
                inkOf(part, at),
                read === at ? "stroke-7" : "stroke-5",
              )}
              cx={21}
              cy={21}
              r={15.9155}
              strokeDasharray={`${arcs[at]!.size} ${100 - arcs[at]!.size}`}
              strokeDashoffset={25 - arcs[at]!.from}
              onPointerEnter={() => setRead(at)}
              onPointerLeave={() => setRead(undefined)}
            />
          ))}
        </svg>
        <p className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <b className="font-normal text-xl leading-tight">
            {count(read === undefined ? whole : parts[read]!.value)}
          </b>
          <span className="text-dim text-sm">{read === undefined ? unit : parts[read]!.name}</span>
        </p>
      </div>
      <Key parts={parts} read={read} onRead={setRead} />
    </figure>
  );
}

export function Parts({
  parts,
  label,
  unit = count,
}: {
  parts: Part[];
  label: string;
  unit?: (value: number) => string;
}) {
  return (
    <figure>
      <div className="slanted mx-1 mb-3.5 flex h-7 gap-0.5" role="img" aria-label={label}>
        {parts.map(
          (part, at) =>
            part.value > 0 && (
              <i
                key={part.name}
                className={cx(inkOf(part, at), "min-w-0.5 basis-0 bg-(--plate)")}
                style={{ flexGrow: part.value }}
                title={`${part.name}, ${unit(part.value)}`}
              />
            ),
        )}
      </div>
      <Key parts={parts} unit={unit} />
    </figure>
  );
}

// a name, a bar as long as its share of the largest, its number, then its percent of the whole if there's one
export function Shares({
  rows,
  whole,
}: {
  rows: [name: ReactNode, value: number, shown?: ReactNode][];
  whole?: number;
}) {
  const high = Math.max(1, ...rows.map(([, value]) => value));
  return (
    <ul className="grid grid-cols-[minmax(0,max-content)_minmax(3rem,1fr)_max-content_max-content] items-center gap-x-3.5 gap-y-1.5">
      {rows.map(([name, value, shown], at) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows are replaced whole
        <li key={at} className="contents">
          <span className="truncate">{name}</span>
          <Fill value={value} high={high} className={cx(!!shown && "max-sm:hidden")} />
          <b
            className={cx(
              "text-end font-normal",
              whole === undefined && "col-span-2",
              !!shown && "max-sm:col-span-3",
            )}
          >
            {shown ?? count(value)}
          </b>
          {whole !== undefined && (
            <small className="text-end text-dim text-sm">{percent(value, whole)}</small>
          )}
        </li>
      ))}
    </ul>
  );
}

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
const HEATS = ["bg-white/5", "bg-[#1f4a6b]", "bg-[#2f77ac]", "bg-[#58aee6]", "bg-[#c9ecff]"];
const HEAT_ROW =
  "mb-0.5 grid grid-cols-[2.25rem_repeat(24,minmax(0,1fr))] gap-0.5 md:grid-cols-[2.25rem_repeat(24,minmax(0,1fr))_5.5rem]";

// a row a weekday, a cell an hour, five steps of one blue: each hour's total over it, each day's beside it
export function Heat({
  count: found,
  unit,
}: {
  count: (weekday: number, hour: number) => number;
  unit: string;
}) {
  const [read, setRead] = useState<[day: number, hour: number]>();
  const cells = WEEK.map((_, day) => HOURS.map((hour) => found(day, hour)));
  const high = Math.max(1, ...cells.flat());
  const hours = HOURS.map((hour) => sum(cells.map((day) => day[hour]!)));
  const days = cells.map(sum);
  const busiest = cells.flat().indexOf(high);
  const [day, hour] = read ?? [Math.floor(busiest / 24), busiest % 24];
  // on a square root scale: one crowded hour doesn't leave every other dark
  const step = (value: number) => (value ? Math.ceil(Math.sqrt(value / high) * 4) : 0);
  return (
    <div className="text-dim text-sm" onPointerLeave={() => setRead(undefined)}>
      <p className="mb-2.5">
        {read ? "" : "Busiest on "}
        {WEEK[day]} at {clock(hour)},{" "}
        <b className="font-normal text-white">{count(cells[day]![hour]!)}</b> {unit}
      </p>
      <div className={HEAT_ROW} aria-hidden="true">
        <span />
        {hours.map((total, at) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a column is its hour
          <span key={at} className="flex h-9 items-end">
            <i
              className={cx("min-h-px flex-1", at === hour ? "bg-white" : "bg-white/40")}
              style={{ height: `${(100 * total) / Math.max(1, ...hours)}%` }}
            />
          </span>
        ))}
      </div>
      {WEEK.map((name, weekday) => (
        <div key={name} className={HEAT_ROW}>
          <span className={cx(weekday === day && "text-white")}>{name}</span>
          {HOURS.map((at) => (
            <i
              key={at}
              className={cx(
                "h-6",
                HEATS[step(cells[weekday]![at]!)],
                weekday === day && at === hour && "outline-2 outline-white outline-offset-1",
              )}
              onPointerEnter={() => setRead([weekday, at])}
            />
          ))}
          <Filled
            value={days[weekday]!}
            high={Math.max(1, ...days)}
            className="ms-1.5 self-center text-white max-md:hidden"
          >
            {count(days[weekday]!)}
          </Filled>
        </div>
      ))}
      <div className={HEAT_ROW} aria-hidden="true">
        <span />
        {HOURS.map((at) => (
          <small key={at} className="text-xs">
            {at % 3 ? "" : at}
          </small>
        ))}
      </div>
      <p className="mt-2 flex items-center justify-end gap-0.5 text-xs" aria-hidden="true">
        Fewer
        {HEATS.map((heat) => (
          <i key={heat} className={cx("h-2.5 w-5 first:ms-1.5 last:me-1.5", heat)} />
        ))}
        More
      </p>
    </div>
  );
}

const ROW = 34; // px a row of a fan is high

// where one thing led: a band to each row, as thick as its share
export function Fan({
  from,
  rows,
  label,
}: {
  from: ReactNode;
  rows: { name: ReactNode; value: number; faint?: boolean }[];
  label: string;
}) {
  const whole = sum(rows.map((row) => row.value));
  const high = Math.max(1, ...rows.map((row) => row.value));
  const thick = rows.map((row) => Math.max(1, (row.value / high) * (ROW - 8)));
  const height = rows.length * ROW;
  const top = (height - sum(thick)) / 2;
  return (
    <div className="grid grid-cols-[3.75rem_minmax(0,1fr)] items-center md:grid-cols-[max-content_7.5rem_minmax(0,1fr)]">
      <p className="pe-3 text-end text-dim max-md:hidden">
        {from}
        <b className="block font-normal text-2xl text-white leading-tight">{count(whole)}</b>
      </p>
      <svg
        className="w-full fill-none"
        height={height}
        viewBox={`0 0 120 ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={label}
      >
        {rows.map((row, at) => {
          const start = top + sum(thick.slice(0, at)) + thick[at]! / 2;
          const end = at * ROW + ROW / 2;
          return (
            <path
              // biome-ignore lint/suspicious/noArrayIndexKey: rows are replaced whole
              key={at}
              className={row.faint ? "stroke-red/50" : "stroke-white/50"}
              d={`M0 ${start}C60 ${start} 60 ${end} 120 ${end}`}
              strokeWidth={thick[at]}
            />
          );
        })}
      </svg>
      <ol>
        {rows.map((row, at) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: rows are replaced whole
            key={at}
            className="grid grid-cols-[minmax(0,1fr)_max-content_2.75rem] items-center gap-3 ps-2.5"
            style={{ height: ROW }}
          >
            <span className={cx("truncate", row.faint && "text-red")}>{row.name}</span>
            <b className="font-normal">{count(row.value)}</b>
            <small className="text-end text-dim text-sm">{percent(row.value, whole)}</small>
          </li>
        ))}
      </ol>
    </div>
  );
}
