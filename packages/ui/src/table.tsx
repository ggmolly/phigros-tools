import type { ComponentProps } from "react";
import { cx } from "./cx.js";
import { ChevronDown, ChevronUp } from "./icons.js";

/** A table whose rows go down the slant. A long one scrolls in a box of its own. */
export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <table
      {...props}
      className={cx(
        "slanted base:w-full base:border-separate base:border-spacing-x-0 base:border-spacing-y-1.5",
        className,
      )}
    />
  );
}

export function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return <tr {...props} className={cx("*:[td]:bg-fill", className)} />;
}

/** A column's name. sort says how the rows are sorted by it, a TableSort in it changes that. */
export function TableHeader({
  sort,
  className,
  children,
  ...props
}: Omit<ComponentProps<"th">, "aria-sort"> & { sort?: "ascending" | "descending" | "none" }) {
  return (
    <th
      scope="col"
      {...props}
      aria-sort={sort}
      className={cx(
        "group base:border-line base:border-b base:px-4 base:py-1 base:text-start base:font-normal base:text-dim base:text-sm aria-[sort=ascending]:border-white aria-[sort=descending]:border-white",
        className,
      )}
    >
      <span className="upright inline-block">{children}</span>
    </th>
  );
}

export function TableSort({ className, children, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "inline-flex base:min-h-6 base:cursor-pointer base:items-center base:gap-1 hover:text-glow focus-visible:outline-2 focus-visible:outline-glow group-aria-[sort=ascending]:text-white group-aria-[sort=descending]:text-white",
        className,
      )}
    >
      <ChevronUp className="hidden size-4 group-aria-[sort=ascending]:block" />
      <ChevronDown className="hidden size-4 group-aria-[sort=descending]:block" />
      {children}
    </button>
  );
}

export function TableCell({ className, children, ...props }: ComponentProps<"td">) {
  return (
    <td {...props} className={cx("base:h-10 base:px-4 tabular-nums", className)}>
      <span className="upright inline-block">{children}</span>
    </td>
  );
}
