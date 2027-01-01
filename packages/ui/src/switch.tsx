"use client";

import type { ComponentProps } from "react";
import { cx } from "./cx.js";
import { useField } from "./field.js";
import { Check } from "./icons.js";

/** On or off: the white end goes to the other side, and leaves a check behind it. */
export function Switch({
  className,
  ...props
}: Omit<ComponentProps<"input">, "type" | "role" | "children">) {
  return (
    <span
      className={cx(
        "slanted relative inline-flex base:h-7 base:w-16 shrink-0 base:items-center base:bg-black/35 has-focus-visible:outline-2 has-focus-visible:outline-glow has-focus-visible:outline-offset-2 has-disabled:opacity-40",
        className,
      )}
    >
      <input
        {...useField(props)}
        {...props}
        type="checkbox"
        // biome-ignore lint/a11y/useAriaPropsForRole: a checkbox already tells whether it's checked
        role="switch"
        className="peer absolute inset-0 size-full cursor-pointer appearance-none outline-none"
      />
      <Check className="upright ms-1.5 size-4 opacity-0 peer-checked:opacity-100" />
      <span className="pointer-events-none absolute inset-y-0 start-0 w-1/2 bg-white transition-[inset] peer-checked:start-1/2 motion-reduce:transition-none forced-colors:bg-[CanvasText]" />
    </span>
  );
}
