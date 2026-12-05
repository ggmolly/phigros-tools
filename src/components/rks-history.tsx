import { useState } from "react";
import { useFormat, useT } from "../i18n";
import type { PlayerProfile } from "../plays";
import { signed } from "./primitives";

const MIN_SPAN = 0.1;

/**
 * A glowing white line over a faint area, drawn between `low` and `high`. Hovering reads a point through `tip`.
 */
export function LinePlot({
  values,
  low,
  high,
  label,
  tip,
}: {
  values: number[];
  low: number;
  high: number;
  label: string;
  tip: (index: number) => React.ReactNode;
}) {
  const [hover, setHover] = useState<number>();
  // a single point is a flat line across the chart
  const drawn = values.length === 1 ? [values[0]!, values[0]!] : values;
  const coords = drawn.map(
    (value, index) =>
      [(index / (drawn.length - 1)) * 100, 92 - ((value - low) / (high - low)) * 84] as const,
  );
  const line = coords.map(([x, y]) => `${x},${y}`).join(" ");
  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = Math.round(((event.clientX - box.left) / box.width) * (values.length - 1));
    setHover(Math.max(0, Math.min(values.length - 1, at)));
  };
  return (
    <div className="rks-plot" onPointerMove={pick} onPointerLeave={() => setHover(undefined)}>
      <svg
        className="rks-chart"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        role="img"
        aria-label={label}
      >
        <polygon className="rks-area" points={`0,100 ${line} 100,100`} />
        {hover !== undefined && (
          <line
            className="rks-version"
            x1={coords[hover]![0]}
            x2={coords[hover]![0]}
            y1={0}
            y2={100}
            vectorEffect="non-scaling-stroke"
          />
        )}
        <polyline className="rks-line" points={line} vectorEffect="non-scaling-stroke" />
      </svg>
      {hover !== undefined && (
        <p
          className={`rks-tip${coords[hover]![0] > 70 ? " end" : ""}`}
          style={{ left: `${coords[hover]![0]}%` }}
        >
          {tip(hover)}
        </p>
      )}
    </div>
  );
}

const DAY: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" };

/**
 * A player's RKS once a day as a small line, hovering reads a day's RKS and rank, then how their RKS and rank moved
 * since the day before the last.
 */
export function RksTrend({ history }: { history: PlayerProfile["history"] }) {
  const t = useT();
  const format = useFormat();
  if (!history.length) return null;
  const values = history.map((day) => day.rks);
  const min = Math.min(...values);
  const max = Math.max(...values);
  // a change of a few thousandths stays small: the line spans at least a tenth of RKS, centered
  const span = Math.max(max - min, MIN_SPAN);
  const middle = (min + max) / 2;
  const [before, now] = history.slice(-2);
  // as shown: two values that read the same make no change
  const shown = (rks: number) => Number(rks.toFixed(3));
  return (
    <div className="profile-trend">
      <LinePlot
        values={values}
        low={middle - span / 2}
        high={middle + span / 2}
        label={t.history.trend(history.length, values[0]!.toFixed(3), values.at(-1)!.toFixed(3))}
        tip={(index) => (
          <>
            <span className="meta">{format.date(history[index]!.day, DAY)}</span>
            <span>RKS {history[index]!.rks.toFixed(3)}</span>
            <span>#{format.number(history[index]!.rank)}</span>
          </>
        )}
      />
      {now && (
        <p className="meta">
          {t.profile.recap(
            signed(shown(now.rks) - shown(before!.rks), 3),
            format.date(before!.day, DAY),
            now.rank === before!.rank
              ? undefined
              : [format.number(before!.rank), format.number(now.rank)],
          )}
        </p>
      )}
    </div>
  );
}
