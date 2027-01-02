"use client";

import {
  type ComponentProps,
  createContext,
  type PointerEvent,
  type ReactNode,
  useContext,
  useState,
} from "react";
import { cx } from "./cx.js";
import type { Labelled } from "./types.js";

type Plot = { low: number; high: number; count: number; active?: number };

const PlotContext = createContext<Plot>({ low: 0, high: 1, count: 1 });
const share = ({ low, high }: Plot, value: number) => ((value - low) / (high - low)) * 100;

/** Round values to write along a graph that holds these, the first and the last ones being its ends. */
export function ticksOf(low: number, high: number, about = 4) {
  const rough = (high - low || 1) / about;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((each) => each * power).find((each) => each >= rough)!;
  const first = Math.floor(low / step);
  const last = Math.max(first + 1, Math.ceil(high / step));
  return Array.from({ length: last - first + 1 }, (_, index) =>
    Number(((first + index) * step).toPrecision(12)),
  );
}

/** Where values are drawn, from `low` to `high`, with `count` of them along it. The pointer and the arrow keys go
 * through them, a GraphTip says what the one reached is. */
export function Graph({
  low = 0,
  high,
  count,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { low?: number; high: number; count: number } & Labelled) {
  const [active, setActive] = useState<number>();
  const at = (index: number) => setActive(Math.max(0, Math.min(count - 1, index)));
  const point = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    at(Math.floor(((event.clientX - box.left) / box.width) * count));
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: what it groups is a drawing, not a form
    <div
      role="group"
      dir="ltr" // as its labels, it goes the same way in every language
      // biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys read its values one by one
      tabIndex={0}
      {...props}
      className={cx(
        "relative base:h-40 base:border-line base:border-b focus-visible:outline-2 focus-visible:outline-glow focus-visible:outline-offset-4",
        className,
      )}
      onPointerDown={point}
      onPointerMove={point}
      // a finger leaves as it's lifted: what it reached stays until the graph loses the focus
      onPointerLeave={(event) => event.pointerType === "mouse" && setActive(undefined)}
      onBlur={() => setActive(undefined)}
      onKeyDown={(event) => {
        const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (by) at(active === undefined ? (by < 0 ? count - 1 : 0) : active + by);
      }}
    >
      <PlotContext value={{ low, high, count, active }}>{children}</PlotContext>
    </div>
  );
}

/** A hairline across the graph, with what its value is. */
export function GraphRule({
  value,
  className,
  children,
  ...props
}: ComponentProps<"span"> & { value: number }) {
  const plot = useContext(PlotContext);
  return (
    <span
      {...props}
      className={cx(
        "pointer-events-none base:absolute base:inset-x-0 base:border-fill base:border-t base:text-dim base:text-xs",
        className,
      )}
      style={{ bottom: `${share(plot, value)}%` }}
    >
      <span className="absolute bottom-0">{children}</span>
    </span>
  );
}

// a value is in the middle of its share of the width, as a bar is
const middle = (index: number, count: number) => ((index + 0.5) / count) * 100;

/** A line through values, in the color of the text. `area` fills what's under it. */
export function GraphLine({
  values,
  area = false,
  className,
  ...props
}: Omit<ComponentProps<"svg">, "values"> & { values: readonly number[]; area?: boolean }) {
  const plot = useContext(PlotContext);
  const points = values.map(
    (value, index) => [middle(index, plot.count), 100 - share(plot, value)] as const,
  );
  const line = points.join(" ");
  const active = plot.active === undefined ? undefined : points[plot.active];
  return (
    <>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        {...props}
        className={cx(
          "base:absolute base:inset-0 base:size-full overflow-visible drop-shadow-sm",
          className,
        )}
      >
        {area && (
          <polygon
            points={`${points[0]?.[0]},100 ${line} ${points.at(-1)?.[0]},100`}
            className="fill-current opacity-10"
          />
        )}
        <polyline
          points={line}
          vectorEffect="non-scaling-stroke"
          className="fill-none stroke-2 stroke-current"
          strokeLinejoin="round"
        />
      </svg>
      {active && (
        <span
          className={cx(
            "base:absolute base:-m-1 base:size-2 rounded-full base:bg-current ring-2 ring-black",
            className,
          )}
          style={{ left: `${active[0]}%`, top: `${active[1]}%` }}
        />
      )}
    </>
  );
}

/** How values went, small enough for a cell or a Stat, in the color of the text. It has no scale: say the numbers beside
 * it, or in its aria-label. */
export function Sparkline({
  values,
  low = 0,
  high = Math.max(low + 1, ...values),
  "aria-label": label,
  className,
  ...props
}: Omit<ComponentProps<"svg">, "values"> & {
  values: readonly number[];
  low?: number;
  high?: number;
}) {
  const points = values.map(
    (value, index) =>
      `${(index / Math.max(1, values.length - 1)) * 100},${100 - share({ low, high, count: 1 }, value)}`,
  );
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
      aria-hidden={!label}
      {...props}
      className={cx("base:h-6 base:w-28 overflow-visible", className)}
    >
      <polyline
        points={points.join(" ")}
        vectorEffect="non-scaling-stroke"
        className="fill-none stroke-[1.5] stroke-current"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Columns, a GraphBar for each place. */
export function GraphBars({ className, ...props }: ComponentProps<"div">) {
  return (
    <div {...props} className={cx("base:absolute base:inset-0 flex base:gap-0.5", className)} />
  );
}

/** A column, its GraphParts put one over another. */
export function GraphBar({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cx(
        "flex base:min-w-0 base:flex-1 flex-col-reverse base:gap-0.5 *:last:rounded-t-sm hover:bg-fill",
        className,
      )}
    />
  );
}

export function GraphPart({
  value,
  className,
  ...props
}: ComponentProps<"span"> & { value: number }) {
  const plot = useContext(PlotContext);
  return (
    <span
      {...props}
      className={cx("base:min-h-0.5 forced-color-adjust-none", className)}
      style={{ height: `${share(plot, plot.low + value)}%` }}
    />
  );
}

/** What the place reached is, from its index. */
export function GraphTip({
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "children"> & { children: (index: number) => ReactNode }) {
  const { active, count } = useContext(PlotContext);
  const at = active === undefined ? 0 : middle(active, count);
  return (
    <div
      role="status"
      {...props}
      className={cx(
        "pointer-events-none base:absolute base:top-2 base:z-1 base:bg-panel base:px-3 base:py-1.5 base:text-sm empty:hidden",
        at > 60 ? "-translate-x-[calc(100%+0.75rem)]" : "translate-x-3",
        className,
      )}
      style={{ left: `${at}%` }}
    >
      {active !== undefined && children(active)}
    </div>
  );
}

/** What each place is, under the graph. */
export function GraphLabels({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      dir="ltr"
      {...props}
      className={cx(
        "base:mt-1 flex base:text-center base:text-dim base:text-sm *:min-w-0 *:flex-1",
        className,
      )}
    />
  );
}

export function GraphLegend({ className, ...props }: ComponentProps<"ul">) {
  return (
    <ul
      {...props}
      className={cx(
        "base:mt-2 flex flex-wrap base:gap-x-5 base:gap-y-1 base:text-dim base:text-sm",
        className,
      )}
    />
  );
}

/** What a color of the graph is: its color is a plate-* class. */
export function GraphKey({ className, ...props }: ComponentProps<"li">) {
  return (
    <li
      {...props}
      className={cx(
        "flex base:items-center base:gap-1.5 before:slanted before:size-2.5 before:bg-(--plate) before:forced-color-adjust-none",
        className,
      )}
    />
  );
}
