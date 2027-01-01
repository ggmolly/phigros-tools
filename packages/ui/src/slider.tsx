"use client";

import { type ComponentProps, createContext, useContext } from "react";
import { cx } from "./cx.js";
import { useField } from "./field.js";
import type { Labelled } from "./types.js";

type Scale = { min: number; max: number; step?: number | "any" };

const ScaleContext = createContext<Scale>({ min: 0, max: 100 });
export const ScaleProvider = ScaleContext.Provider;

// the middle of a thumb, which stays whole at both ends: --thumb is its width
function usePlace() {
  const { min, max } = useContext(ScaleContext);
  return (value: number) =>
    `calc(var(--thumb) / 2 + (100% - var(--thumb)) * ${(value - min) / (max - min)})`;
}

/** What goes from a value to another of the scale. */
export function Span({
  from,
  to,
  style,
  ...props
}: ComponentProps<"span"> & { from?: number; to: number }) {
  const place = usePlace();
  return (
    <span
      {...props}
      style={{
        insetInlineStart: from === undefined ? 0 : place(from),
        insetInlineEnd: `calc(100% - ${place(to)})`,
        ...style,
      }}
    />
  );
}

export type ThumbProps = Omit<
  ComponentProps<"input">,
  "type" | "value" | "defaultValue" | "min" | "max" | "step"
> & { value: number; onValueChange: (value: number) => void };

/** A handle on the scale: a native range that can't be seen, and children drawn where its thumb is. */
export function Thumb({ value, onValueChange, className, children, ...props }: ThumbProps) {
  const scale = useContext(ScaleContext);
  const place = usePlace();
  return (
    <>
      <input
        {...useField(props)}
        {...scale}
        {...props}
        type="range"
        value={value}
        onChange={(event) => onValueChange(event.currentTarget.valueAsNumber)}
        // several handles share the box: then only their thumbs take presses
        className="pointer-events-none absolute inset-0 z-1 size-full cursor-pointer appearance-none opacity-0 only-of-type:pointer-events-auto [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-10 [&::-moz-range-thumb]:w-(--thumb) [&::-moz-range-thumb]:rounded-none [&::-moz-range-thumb]:border-0 [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-10 [&::-webkit-slider-thumb]:w-(--thumb) [&::-webkit-slider-thumb]:appearance-none"
      />
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none base:absolute base:w-(--thumb) -translate-x-1/2 rtl:translate-x-1/2 [input:focus-visible+&]:outline-2 [input:focus-visible+&]:outline-glow [input:focus-visible+&]:outline-offset-2",
          className,
        )}
        style={{ insetInlineStart: place(value) }}
      >
        {children}
      </span>
    </>
  );
}

/** A scale to slide on, with a SliderThumb per value and a SliderFill. */
export function Slider({
  min = 0,
  max = 100,
  step,
  className,
  children,
  ...props
}: ComponentProps<"div"> & Partial<Scale>) {
  return (
    <div
      {...props}
      className={cx(
        "slanted base:h-9 base:min-w-32 base:flex-1 base:border-white base:border-x-4 base:px-1.5",
        className,
      )}
    >
      <div className="relative h-full bg-glass [--thumb:3rem]">
        <ScaleProvider value={{ min, max, step }}>{children}</ScaleProvider>
      </div>
    </div>
  );
}

/** Lights the track up to a value, or between two. */
export function SliderFill({ className, ...props }: ComponentProps<typeof Span>) {
  return (
    <Span {...props} className={cx("base:absolute base:inset-y-0 base:bg-white/20", className)} />
  );
}

export function SliderThumb({ className, ...props }: Omit<ThumbProps, "children">) {
  return (
    <Thumb
      {...props}
      className={cx("base:inset-y-0 base:bg-white forced-colors:bg-[CanvasText]", className)}
    />
  );
}

/** A white − or + that moves a value by a step. */
export function StepButton({ className, ...props }: ComponentProps<"button"> & Labelled) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "plate base:plate-white inline-grid base:h-9 base:w-14 shrink-0 base:cursor-pointer base:place-items-center base:text-ink hover:before:shadow-glow disabled:cursor-default disabled:opacity-40 *:[svg]:size-4",
        className,
      )}
    />
  );
}
