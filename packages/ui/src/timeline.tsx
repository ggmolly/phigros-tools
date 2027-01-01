"use client";

import { type ComponentProps, useId } from "react";
import { cx } from "./cx.js";
import { ScaleProvider, Span, Thumb, type ThumbProps } from "./slider.js";

/** Time to move in, in seconds: a TimelineThumb per moment, over a TimelineCurve or a TimelineLine. */
export function Timeline({
  length,
  step = "any",
  className,
  children,
  ...props
}: ComponentProps<"div"> & { length: number; step?: number | "any" }) {
  return (
    <div
      {...props}
      className={cx("relative base:h-10 base:min-w-32 base:flex-1 [--thumb:1.5rem]", className)}
    >
      <ScaleProvider value={{ min: 0, max: length, step }}>{children}</ScaleProvider>
    </div>
  );
}

/** How much there is along the time, white up to `played`. */
export function TimelineCurve({
  values,
  played,
  className,
  ...props
}: Omit<ComponentProps<"svg">, "values"> & { values: readonly number[]; played: number }) {
  const clip = useId();
  const high = Math.max(...values);
  const points = values.map(
    (value, index) => `${(index / (values.length - 1)) * 100},${100 - (value / high) * 100}`,
  );
  const shape = `0,100 ${points.join(" ")} 100,100`;
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      {...props}
      className={cx(
        "base:absolute base:inset-x-3 base:bottom-0 base:h-7 base:w-[calc(100%-1.5rem)] fill-white/30 rtl:-scale-x-100",
        className,
      )}
    >
      <polygon points={shape} />
      <clipPath id={clip}>
        <rect width={played * 100} height={100} />
      </clipPath>
      <polygon points={shape} clipPath={`url(#${clip})`} className="fill-white" />
    </svg>
  );
}

/** A thin line under the handles, lit from a moment to another. */
export function TimelineLine({ className, ...props }: ComponentProps<typeof Span>) {
  return (
    <>
      <span className="absolute inset-x-3 top-1/2 h-1 -translate-y-1/2 bg-line" />
      <Span
        {...props}
        className={cx(
          "base:absolute base:top-1/2 base:h-1 -translate-y-1/2 base:bg-white",
          className,
        )}
      />
    </>
  );
}

/** A named part of the time. */
export function TimelineMark({ className, children, ...props }: ComponentProps<typeof Span>) {
  return (
    <Span
      {...props}
      className={cx(
        "base:absolute base:top-1/2 base:h-2.5 -translate-y-1/2 base:bg-white/60 base:text-dim base:text-sm",
        className,
      )}
    >
      <span className="absolute top-full">{children}</span>
    </Span>
  );
}

/** A moment to drag, what it says over it. */
export function TimelineThumb({ className, children, ...props }: ThumbProps) {
  return (
    <Thumb {...props} className={cx("base:inset-y-0 grid base:place-items-center", className)}>
      <span className="slanted h-full max-h-7 w-1 bg-white forced-colors:bg-[CanvasText]" />
      <span className="absolute bottom-full whitespace-nowrap text-sm">{children}</span>
    </Thumb>
  );
}
