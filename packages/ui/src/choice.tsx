"use client";

import { type ComponentProps, createContext, useContext, useId } from "react";
import { cx } from "./cx.js";
import { useField } from "./field.js";

const GroupContext = createContext<string | undefined>(undefined);

/** Choices of which one is picked: the arrow keys go through them. */
export function ChoiceGroup({ className, ...props }: ComponentProps<"fieldset">) {
  return (
    <GroupContext value={useId()}>
      <fieldset {...useField(props)} {...props} className={cx("base:min-w-0", className)} />
    </GroupContext>
  );
}

/** One of them, white once picked or in the color of a picked-* class. Its color until then is a plate-* class. */
export function Choice({ className, children, ...props }: Omit<ComponentProps<"input">, "type">) {
  const group = useContext(GroupContext);
  return (
    <label
      className={cx(
        "plate grid base:cursor-pointer base:place-items-center base:text-center has-checked:picked has-disabled:cursor-default forced-colors:has-checked:underline has-disabled:opacity-40",
        className,
      )}
    >
      <input type="radio" name={group} {...props} className="sr-only" />
      {children}
    </label>
  );
}

/** A few choices side by side. */
export function Segments({ className, ...props }: ComponentProps<"fieldset">) {
  return <ChoiceGroup {...props} className={cx("flex flex-wrap base:px-1", className)} />;
}

export function Segment({ className, ...props }: ComponentProps<typeof Choice>) {
  return (
    <Choice
      {...props}
      className={cx(
        "base:plate-glass base:min-h-9 base:flex-1 base:whitespace-nowrap base:px-4 hover:text-glow",
        className,
      )}
    />
  );
}

/** Ticked or not, its text at its side. */
export function Checkbox({ className, children, ...props }: Omit<ComponentProps<"input">, "type">) {
  return (
    <label
      className={cx(
        "inline-flex base:cursor-pointer base:items-center base:gap-2 base:text-lg",
        className,
      )}
    >
      <input
        type="checkbox"
        {...props}
        className="grid size-4.5 shrink-0 cursor-[inherit] appearance-none place-items-center rounded-sm border-[1.5px] border-current before:h-1.5 before:w-2.5 before:-translate-y-px before:-rotate-45 before:border-current before:border-b-[1.5px] before:border-l-[1.5px] before:scale-0 before:opacity-0 before:transition-[scale,opacity] before:duration-150 checked:before:scale-100 checked:before:opacity-100 motion-reduce:before:transition-none focus-visible:outline-2 focus-visible:outline-glow focus-visible:outline-offset-2 disabled:opacity-40"
      />
      {children}
    </label>
  );
}
