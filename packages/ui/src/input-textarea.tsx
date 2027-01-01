"use client";

import { type ComponentProps, useEffect, useState } from "react";
import { cx } from "./cx.js";
import { INPUT, useField } from "./field.js";

/** A text of several lines. Its box grows with it between a `min-h-*` and a `max-h-*`, then scrolls. */
export function InputTextarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      {...useField(props)}
      {...props}
      className={cx(
        INPUT,
        "field-sizing-content block base:max-h-72 base:min-h-24 base:resize-none base:py-2 not-supports-[field-sizing:content]:base:resize-y",
        className,
      )}
    />
  );
}

/** How many characters are left, as a sentence. A screen reader only says it once the typing stops. */
export function InputTextareaCount({
  className,
  children,
  ...props
}: ComponentProps<"p"> & { children: string }) {
  const [said, setSaid] = useState(children);
  useEffect(() => {
    const timer = setTimeout(setSaid, 1000, children);
    return () => clearTimeout(timer);
  }, [children]);
  return (
    <p
      {...props}
      className={cx("relative base:text-end base:text-dim base:text-sm tabular-nums", className)}
    >
      <span aria-hidden="true">{children}</span>
      <span role="status" className="sr-only">
        {said}
      </span>
    </p>
  );
}
