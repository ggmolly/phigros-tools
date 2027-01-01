"use client";

import { type ComponentProps, createContext, useContext, useId } from "react";
import { ArrowPlate } from "./button.js";
import { cx } from "./cx.js";
import { ArrowDown } from "./icons.js";

const NameContext = createContext<string | undefined>(undefined);

/** Panels one under the other. With `single`, opening one closes the one that was open. */
export function Accordion({
  single,
  className,
  ...props
}: ComponentProps<"section"> & { single?: boolean }) {
  const name = useId();
  return (
    <NameContext value={single ? name : undefined}>
      <section {...props} className={cx("grid base:gap-2", className)} />
    </NameContext>
  );
}

/** A titled box. It holds a PanelHead and a PanelBody, or a PanelFold of a PanelToggle and a PanelBody. */
export function Panel({ className, ...props }: ComponentProps<"div">) {
  return (
    <div {...props} className={cx("grid grid-cols-[minmax(0,1fr)_auto] base:mx-2", className)} />
  );
}

const HEAD =
  "plate base:plate-fill flex base:min-h-12 base:items-center base:gap-x-3 base:ps-6 base:pe-4 base:py-1 base:wrap-break-word base:text-lg";

/** The title of a panel that's always open. */
export function PanelHead({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cx(HEAD, className)} />;
}

/** The part of a panel that folds, closed unless it's `open`. Finding a word of its body in the page opens it. */
export function PanelFold({ className, ...props }: ComponentProps<"details">) {
  return (
    <details
      name={useContext(NameContext)}
      {...props}
      className={cx(
        // the columns of the panel are its own too, which leaves room for PanelActions beside the title
        "col-span-full row-span-2 row-start-1 grid grid-cols-subgrid grid-rows-subgrid",
        "details-content:col-span-full details-content:overflow-clip details-content:[interpolate-size:allow-keywords] not-open:details-content:h-0",
        "motion-safe:details-content:transition-[height,content-visibility] motion-safe:details-content:transition-discrete motion-safe:details-content:duration-200 motion-safe:details-content:ease-out",
        className,
      )}
    />
  );
}

/** The title of a PanelFold, pressed to open and close it. What else can be pressed goes in PanelActions. */
export function PanelToggle({ className, children, ...props }: ComponentProps<"summary">) {
  return (
    <summary
      {...props}
      className={cx(
        HEAD,
        "base:cursor-pointer hover:text-glow [&::-webkit-details-marker]:hidden",
        className,
      )}
    >
      <ArrowPlate className="-ms-6 h-auto w-12 self-stretch *:transition-[rotate] *:duration-200 motion-reduce:*:transition-none [[open]>summary>&]:*:rotate-180">
        <ArrowDown className="size-5" />
      </ArrowPlate>
      {children}
    </summary>
  );
}

/** Buttons at the end of the title. They're beside PanelFold, not in it, so pressing one doesn't fold the panel. */
export function PanelActions({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cx("col-start-2 row-start-1 flex base:ms-1 base:gap-1", className)}
    />
  );
}

export function PanelBody({ className, ...props }: ComponentProps<"div">) {
  return (
    // a panel inside this one isn't of the same accordion
    <NameContext value={undefined}>
      <div
        {...props}
        className={cx("col-span-full base:bg-glass base:px-6 base:py-4", className)}
      />
    </NameContext>
  );
}
