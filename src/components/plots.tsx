import { type CSSProperties, type ReactNode, useState } from "react";

// plots drawn only by /admin (styles/admin.css)
// a lone series is white like the RKS line, several take INKS in order

export type Series = { name: string; values: number[]; ink?: string };
export type Part = { name: string; value: number; ink?: string };

// checked together on the dark panels for colour blind readers
export const INKS = ["#fff", "#4aa3e6", "#c4951a", "#e5649f", "#9478ee", "#3fae64"];
const inkOf = (of: { ink?: string }, at: number) => of.ink ?? INKS[at % INKS.length]!;
const share = (value: number, high: number) => ({ "--share": value / high }) as CSSProperties;
export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const count = (value: number) => value.toLocaleString("en", { maximumFractionDigits: 1 });
export const percent = (part: number, whole: number, digits = 0) =>
  `${((100 * part) / Math.max(1, whole)).toFixed(digits)}%`;

// where a scale ends: 1, 2 or 5 times a power of ten, the first at or over the largest value
function ceiling(value: number) {
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((step) => step * power).find((step) => step >= value)!;
}

function Rules({ high, unit }: { high: number; unit: (value: number) => string }) {
  return (
    <>
      <span className="plot-rule" style={{ top: 0 }}>
        {unit(high)}
      </span>
      <span className="plot-rule" style={{ top: "50%" }}>
        {unit(high / 2)}
      </span>
    </>
  );
}

function Tip({ at, title, rows }: { at: number; title: string; rows: [Series, string, string][] }) {
  return (
    <p className={`rks-tip${at > 0.6 ? " end" : ""}`} style={{ left: `${at * 100}%` }}>
      <span className="meta">{title}</span>
      {rows.map(([series, ink, value]) => (
        <span key={series.name}>
          <i className="plot-key" style={{ background: ink }} />
          <b>{value}</b> {series.name}
        </span>
      ))}
    </p>
  );
}

function Legend({ series }: { series: { name: string; ink?: string }[] }) {
  return (
    <ul className="plot-legend">
      {series.map((each, at) => (
        <li key={each.name}>
          <i className="plot-key" style={{ background: inkOf(each, at) }} />
          {each.name}
        </li>
      ))}
    </ul>
  );
}

type Plot = {
  series: Series[];
  at: (index: number) => string;
  label: string;
  unit?: (value: number) => string;
};

export function Trend({ series, at, label, unit = count }: Plot) {
  const [hover, setHover] = useState<number>();
  const length = series[0]!.values.length;
  const high = ceiling(Math.max(1, ...series.flatMap((each) => each.values)));
  const x = (index: number) => (length > 1 ? (index / (length - 1)) * 100 : 50);
  const y = (value: number) => 100 - (value / high) * 100;
  // a single point is a flat line across the plot
  const line = (values: number[]) =>
    length > 1
      ? values.map((value, index) => `${x(index)},${y(value)}`).join(" ")
      : `0,${y(values[0]!)} 100,${y(values[0]!)}`;
  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.round(((event.clientX - box.left) / box.width) * (length - 1));
    setHover(Math.max(0, Math.min(length - 1, index)));
  };
  return (
    <figure className="plot">
      <div className="plot-box" onPointerMove={pick} onPointerLeave={() => setHover(undefined)}>
        <Rules high={high} unit={unit} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={label}>
          {series.length === 1 && (
            <polygon className="plot-area" points={`0,100 ${line(series[0]!.values)} 100,100`} />
          )}
          {hover !== undefined && (
            <line
              className="plot-cross"
              x1={x(hover)}
              x2={x(hover)}
              y1={0}
              y2={100}
              vectorEffect="non-scaling-stroke"
            />
          )}
          {series.map((each, n) => (
            <polyline
              key={each.name}
              className="plot-line"
              style={{ stroke: inkOf(each, n) }}
              points={line(each.values)}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {hover !== undefined && (
          <>
            {series.map((each, n) => (
              <i
                key={each.name}
                className="plot-dot"
                style={{
                  left: `${x(hover)}%`,
                  top: `${y(each.values[hover]!)}%`,
                  background: inkOf(each, n),
                }}
              />
            ))}
            <Tip
              at={x(hover) / 100}
              title={at(hover)}
              rows={series.map((each, n) => [each, inkOf(each, n), unit(each.values[hover]!)])}
            />
          </>
        )}
      </div>
      <p className="plot-ends">
        <span>{at(0)}</span>
        <span>{at(length - 1)}</span>
      </p>
      {series.length > 1 && <Legend series={series} />}
    </figure>
  );
}

export function Columns({ series, at, label, unit = count, names }: Plot & { names?: boolean }) {
  const [hover, setHover] = useState<number>();
  const totals = series[0]!.values.map((_, index) =>
    sum(series.map((each) => each.values[index]!)),
  );
  const high = ceiling(Math.max(1, ...totals));
  // biome-ignore-start lint/suspicious/noArrayIndexKey: a column is its place
  return (
    <figure className="plot">
      <div className="plot-box" onPointerLeave={() => setHover(undefined)}>
        <Rules high={high} unit={unit} />
        <div className="columns" role="img" aria-label={label}>
          {totals.map((_, index) => (
            <div key={index} onPointerEnter={() => setHover(index)}>
              {series.map(
                (each, n) =>
                  each.values[index]! > 0 && (
                    <i
                      key={each.name}
                      style={{
                        height: `${(each.values[index]! / high) * 100}%`,
                        background: inkOf(each, n),
                      }}
                    />
                  ),
              )}
            </div>
          ))}
        </div>
        {hover !== undefined && (
          <Tip
            at={(hover + 0.5) / totals.length}
            title={at(hover)}
            rows={series.map((each, n) => [each, inkOf(each, n), unit(each.values[hover]!)])}
          />
        )}
      </div>
      {names ? (
        <p className="plot-names">
          {totals.map((_, index) => (
            <span key={index}>{at(index)}</span>
          ))}
        </p>
      ) : (
        <p className="plot-ends">
          <span>{at(0)}</span>
          <span>{at(totals.length - 1)}</span>
        </p>
      )}
      {series.length > 1 && <Legend series={series} />}
    </figure>
  );
  // biome-ignore-end lint/suspicious/noArrayIndexKey: a column is its place
}

export function Spark({ values }: { values: number[] }) {
  const high = Math.max(1, ...values);
  const points = values.map(
    (value, index) =>
      `${(index / Math.max(1, values.length - 1)) * 100},${96 - (value / high) * 92}`,
  );
  return (
    <svg className="spark" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points.join(" ")} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export type Step = { name: string; value: number; parts?: Part[] };

export function Steps({ steps, unit }: { steps: Step[]; unit: string }) {
  const high = Math.max(1, ...steps.map((step) => step.value));
  return (
    <ol className="steps">
      {steps.map((step, at) => {
        const above = steps[at - 1]?.value;
        const parts = (step.parts ?? []).filter((part) => part.value > 0);
        return (
          <li key={step.name}>
            <span>{step.name}</span>
            <div className="steps-strip" style={share(step.value, high)}>
              {parts.length > 1 ? (
                parts.map((part, n) => (
                  <i
                    key={part.name}
                    style={{ flexGrow: part.value, background: inkOf(part, n + 1) }}
                  />
                ))
              ) : (
                <i />
              )}
            </div>
            <b>{count(step.value)}</b>
            <small>{above ? `${percent(step.value, above)} of the step above` : unit}</small>
            {parts.length > 1 && (
              <ul className="plot-legend">
                {parts.map((part, n) => (
                  <li key={part.name}>
                    <i className="plot-key" style={{ background: inkOf(part, n + 1) }} />
                    {part.name} <b>{count(part.value)}</b>
                  </li>
                ))}
              </ul>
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
    <ul className="plot-parts">
      {parts.map((part, at) => (
        <li
          key={part.name}
          className={read === at ? "read" : undefined}
          onPointerEnter={() => onRead?.(at)}
          onPointerLeave={() => onRead?.()}
        >
          <i className="plot-key" style={{ background: inkOf(part, at) }} />
          <span>{part.name}</span>
          <b>{unit(part.value)}</b>
          <small>{percent(part.value, whole)}</small>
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
    <figure className="ring">
      <div>
        <svg viewBox="0 0 42 42" role="img" aria-label={label}>
          {parts.map((part, at) => (
            <circle
              key={part.name}
              className={read === at ? "read" : undefined}
              cx={21}
              cy={21}
              r={15.9155}
              style={{ stroke: inkOf(part, at) }}
              strokeDasharray={`${arcs[at]!.size} ${100 - arcs[at]!.size}`}
              strokeDashoffset={25 - arcs[at]!.from}
              onPointerEnter={() => setRead(at)}
              onPointerLeave={() => setRead(undefined)}
            />
          ))}
        </svg>
        <p>
          <b>{count(read === undefined ? whole : parts[read]!.value)}</b>
          <span>{read === undefined ? unit : parts[read]!.name}</span>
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
    <figure className="parts">
      <div className="parts-bar" role="img" aria-label={label}>
        {parts.map(
          (part, at) =>
            part.value > 0 && (
              <i
                key={part.name}
                style={{ flexGrow: part.value, background: inkOf(part, at) }}
                title={`${part.name}, ${unit(part.value)}`}
              />
            ),
        )}
      </div>
      <Key parts={parts} unit={unit} />
    </figure>
  );
}

export function Shares({
  rows,
  whole,
}: {
  rows: [name: ReactNode, value: number, shown?: ReactNode][];
  whole?: number;
}) {
  const high = Math.max(1, ...rows.map(([, value]) => value));
  return (
    <ul className={whole ? "shares of" : "shares"}>
      {rows.map(([name, value, shown], at) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows are replaced whole
        <li key={at}>
          <span>{name}</span>
          <i style={share(value, high)} />
          <b>{shown ?? count(value)}</b>
          {whole !== undefined && <small>{percent(value, whole)}</small>}
        </li>
      ))}
    </ul>
  );
}

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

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
    <div className="heat" onPointerLeave={() => setRead(undefined)}>
      <p className="meta">
        {read ? "" : "Busiest on "}
        {WEEK[day]} at {clock(hour)}, <b>{count(cells[day]![hour]!)}</b> {unit}
      </p>
      <div className="heat-hours" aria-hidden="true">
        <span />
        {hours.map((total, at) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a column is its hour
          <i key={at} className={at === hour ? "read" : undefined}>
            <i style={share(total, Math.max(1, ...hours))} />
          </i>
        ))}
      </div>
      {WEEK.map((name, weekday) => (
        <div key={name} className={weekday === day ? "read" : undefined}>
          <span>{name}</span>
          {HOURS.map((at) => (
            <i
              key={at}
              data-step={step(cells[weekday]![at]!)}
              className={weekday === day && at === hour ? "read" : undefined}
              onPointerEnter={() => setRead([weekday, at])}
            />
          ))}
          <b style={share(days[weekday]!, Math.max(1, ...days))}>{count(days[weekday]!)}</b>
        </div>
      ))}
      <div aria-hidden="true">
        <span />
        {HOURS.map((at) => (
          <small key={at}>{at % 3 ? "" : at}</small>
        ))}
      </div>
      <p className="heat-scale" aria-hidden="true">
        Fewer
        {[0, 1, 2, 3, 4].map((at) => (
          <i key={at} data-step={at} />
        ))}
        More
      </p>
    </div>
  );
}

const ROW = 34; // px a row of a fan is high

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
    <div className="fan">
      <p>
        {from}
        <b>{count(whole)}</b>
      </p>
      <svg width="120" height={height} viewBox={`0 0 120 ${height}`} role="img" aria-label={label}>
        {rows.map((row, at) => {
          const start = top + sum(thick.slice(0, at)) + thick[at]! / 2;
          const end = at * ROW + ROW / 2;
          return (
            <path
              // biome-ignore lint/suspicious/noArrayIndexKey: rows are replaced whole
              key={at}
              className={row.faint ? "faint" : undefined}
              d={`M0 ${start}C60 ${start} 60 ${end} 120 ${end}`}
              strokeWidth={thick[at]}
            />
          );
        })}
      </svg>
      <ol>
        {rows.map((row, at) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows are replaced whole
          <li key={at} className={row.faint ? "faint" : undefined}>
            <span>{row.name}</span>
            <b>{count(row.value)}</b>
            <small>{percent(row.value, whole)}</small>
          </li>
        ))}
      </ol>
    </div>
  );
}
