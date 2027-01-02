"use client";

import type { ComponentProps } from "react";
import { ArrowPlate } from "./button.js";
import { cx } from "./cx.js";
import { INPUT, useField } from "./field.js";
import { ArrowDown, ChevronDown } from "./icons.js";

const LOOKS = {
  plate: "min-h-8 w-full min-w-0 bg-clear pe-15 text-end text-lg outline-none",
  box: cx(INPUT, "h-10 overflow-hidden whitespace-nowrap base:pe-10 text-start"),
};

/** The choice beside an arrow that drops the others. Browsers that can draw them as the game does. The `box` look goes
 * with an Input, as in a row of filters: className gives it its width, which the choice then never changes. */
export function Select({
  className,
  look = "plate",
  ...props
}: ComponentProps<"select"> & { look?: keyof typeof LOOKS }) {
  return (
    <span className={cx("relative inline-flex base:max-w-full base:items-center", className)}>
      <select
        {...useField(props)}
        {...props}
        className={cx(
          "peer cursor-pointer appearance-none items-center *:bg-panel *:text-white",
          LOOKS[look],
          "supports-[appearance:base-select]:[&::picker-icon]:hidden supports-[appearance:base-select]:picker:[appearance:base-select] supports-[appearance:base-select]:[appearance:base-select]",
          "picker:mt-1 picker:border-0 picker:bg-panel picker:py-1",
          "picker:opacity-0 picker:transition-[opacity,translate,display,overlay] picker:transition-discrete picker:duration-150 picker:ease-out motion-safe:picker:translate-x-1 motion-safe:picker:-translate-y-3",
          "open:picker:translate-0 open:picker:opacity-100 starting:open:picker:opacity-0 motion-safe:starting:open:picker:translate-x-1 motion-safe:starting:open:picker:-translate-y-3",
          "[&_option::checkmark]:hidden [&_option]:px-5 [&_option]:py-1.5 [&_option:checked]:bg-white [&_option:checked]:text-ink [&_option:hover:not(:checked)]:text-glow",
        )}
      />
      {look === "box" ? (
        <ChevronDown className="pointer-events-none absolute end-3 size-5 text-dim transition-[rotate] duration-150 peer-open:rotate-180 motion-reduce:transition-none" />
      ) : (
        <ArrowPlate className="pointer-events-none absolute end-0 *:transition-[rotate] *:duration-150 motion-reduce:*:transition-none peer-open:*:rotate-180 peer-focus-visible:before:outline-2 peer-focus-visible:before:outline-glow peer-focus-visible:before:outline-offset-2">
          <ArrowDown className="size-5" />
        </ArrowPlate>
      )}
    </span>
  );
}
