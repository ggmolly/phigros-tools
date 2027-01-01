import type { ComponentProps } from "react";
import { cx } from "./cx.js";
import type { Labelled } from "./types.js";

/** The way from the first page down to the one shown, its items set apart by a line on the slant. */
export function Breadcrumb({ className, children, ...props }: ComponentProps<"nav"> & Labelled) {
  return (
    <nav {...props} className={cx("base:text-lg", className)}>
      <ol className="flex flex-wrap items-center gap-x-3">{children}</ol>
    </nav>
  );
}

/** A step of it that holds a link or a button of your own, such as the link of a router. */
export function BreadcrumbItem({ className, ...props }: ComponentProps<"li">) {
  return (
    <li
      {...props}
      className={cx(
        "wrap-anywhere base:py-1 base:text-dim not-last:after:ms-3 not-last:after:inline-block not-last:after:h-[1em] not-last:after:slanted not-last:after:border-current not-last:after:border-s-[1.5px] not-last:after:align-middle base:*:py-1 *:focus-visible:outline-2 *:focus-visible:outline-glow *:focus-visible:outline-offset-2 [&>:is(a,button)]:cursor-pointer [&>:is(a,button)]:hover:text-glow",
        className,
      )}
    />
  );
}

/** A page above the one shown. */
export function BreadcrumbLink(props: ComponentProps<"a">) {
  return (
    <BreadcrumbItem>
      <a {...props} />
    </BreadcrumbItem>
  );
}

/** The page shown, last in the trail. */
export function BreadcrumbPage({ className, ...props }: ComponentProps<"span">) {
  return (
    <BreadcrumbItem>
      <span aria-current="page" {...props} className={cx("base:text-white", className)} />
    </BreadcrumbItem>
  );
}
