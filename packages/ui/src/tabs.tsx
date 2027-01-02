import type { ComponentProps } from "react";
import { cx } from "./cx.js";
import type { Labelled } from "./types.js";

/** The strip of the pages to go to, or of the parts of one. */
export function Tabs({ className, ...props }: ComponentProps<"nav"> & Labelled) {
  return (
    <nav
      {...props}
      className={cx(
        "plate base:plate-glass base:my-1.5 flex flex-wrap base:gap-y-3 base:min-h-11 base:px-4",
        className,
      )}
    />
  );
}

const TAB =
  "plate base:plate-clear base:-my-1.5 base:min-h-14 grid base:cursor-pointer base:place-items-center base:whitespace-nowrap base:px-6 base:text-lg hover:not-current:text-glow current:picked current:text-xl";

/** A tab that shows a part of the page, aria-current on the one shown. That one is white, or in the color of a picked-*
 * class. */
export function Tab({ className, ...props }: ComponentProps<"button">) {
  return <button type="button" {...props} className={cx(TAB, className)} />;
}

export function TabLink({ className, ...props }: ComponentProps<"a">) {
  return <a {...props} className={cx(TAB, className)} />;
}
