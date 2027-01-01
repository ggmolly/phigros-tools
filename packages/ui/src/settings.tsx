import type { ComponentProps } from "react";
import { cx } from "./cx.js";

/** The panel of the game's settings: each row it holds steps along its slant. */
export function Settings({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cx(
        "slanted grid base:gap-5 base:bg-black/15 base:px-8 base:py-5 *:upright",
        className,
      )}
    />
  );
}

const ROW =
  "flex base:min-h-9 base:w-full base:cursor-pointer base:items-center base:gap-4 base:text-start base:text-lg hover:text-glow focus-visible:outline-2 focus-visible:outline-glow focus-visible:outline-offset-4 disabled:opacity-40 *:first:me-auto";

/** A row of settings that is a button itself, such as one ending with an ArrowPlate. */
export function SettingButton({ className, ...props }: ComponentProps<"button">) {
  return <button type="button" {...props} className={cx(ROW, className)} />;
}

export function SettingLink({ className, ...props }: ComponentProps<"a">) {
  return <a {...props} className={cx(ROW, className)} />;
}

/** How far something went, its text black where the white reached it. Without max, it goes from 0 to 1. */
export function Progress({
  value,
  max = 1,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { value: number; max?: number }) {
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      {...props}
      className={cx("min-w-0", className)}
    >
      <div className="slanted relative overflow-hidden bg-fill">
        <span
          className="absolute inset-y-0 start-0 bg-white forced-colors:bg-[Highlight]"
          style={{ width: `${(value / max) * 100}%` }}
        />
        <span className="upright relative flex min-h-9 items-center justify-between gap-4 px-5 text-lg tabular-nums mix-blend-difference *:only:mx-auto">
          {children}
        </span>
      </div>
    </div>
  );
}
