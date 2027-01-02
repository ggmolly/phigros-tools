"use client";

import type { ComponentProps } from "react";
import { ArrowPlate } from "./button.js";
import { cx } from "./cx.js";
import { useField } from "./field.js";
import { ArrowDown } from "./icons.js";

/** The choice beside an arrow that drops the others. Browsers that can draw them as the game does. */
export function Select({ className, ...props }: ComponentProps<"select">) {
  return (
    <span className={cx("relative inline-flex base:max-w-full base:items-center", className)}>
      <select
        {...useField(props)}
        {...props}
        className={cx(
          "peer min-h-8 w-full min-w-0 cursor-pointer appearance-none items-center bg-clear pe-15 text-end text-lg outline-none *:bg-panel *:text-white",
          "supports-[appearance:base-select]:[&::picker-icon]:hidden supports-[appearance:base-select]:picker:[appearance:base-select] supports-[appearance:base-select]:[appearance:base-select]",
          "picker:mt-1 picker:border-0 picker:bg-panel picker:py-1",
          "picker:opacity-0 picker:transition-[opacity,translate,display,overlay] picker:transition-discrete picker:duration-150 picker:ease-out motion-safe:picker:translate-x-1 motion-safe:picker:-translate-y-3",
          "open:picker:translate-0 open:picker:opacity-100 starting:open:picker:opacity-0 motion-safe:starting:open:picker:translate-x-1 motion-safe:starting:open:picker:-translate-y-3",
          "[&_option::checkmark]:hidden [&_option]:px-5 [&_option]:py-1.5 [&_option:checked]:bg-white [&_option:checked]:text-ink [&_option:hover:not(:checked)]:text-glow",
        )}
      />
      <ArrowPlate className="pointer-events-none absolute end-0 *:transition-[rotate] *:duration-150 motion-reduce:*:transition-none peer-open:*:rotate-180 peer-focus-visible:before:outline-2 peer-focus-visible:before:outline-glow peer-focus-visible:before:outline-offset-2">
        <ArrowDown className="size-5" />
      </ArrowPlate>
    </span>
  );
}
