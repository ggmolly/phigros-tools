import type { ComponentProps } from "react";
import { cx } from "./cx.js";
import { Cross } from "./icons.js";
import type { Labelled } from "./types.js";

const LOOKS = {
  white: "base:plate-white base:text-ink hover:before:shadow-glow",
  glass: "base:plate-fill hover:plate-white hover:text-ink",
  danger: "base:plate-in base:text-white hover:before:shadow-glow hover:before:shadow-in",
};

type Look = { look?: keyof typeof LOOKS };

const button = (look: keyof typeof LOOKS, className?: string) =>
  cx(
    "plate inline-flex base:min-h-10 base:cursor-pointer base:items-center base:justify-center base:gap-2 base:px-6 base:py-1 base:text-center disabled:pointer-events-none disabled:opacity-40",
    LOOKS[look],
    className,
  );

export function Button({ look = "white", className, ...props }: ComponentProps<"button"> & Look) {
  return <button type="button" {...props} className={button(look, className)} />;
}

export function ButtonLink({ look = "white", className, ...props }: ComponentProps<"a"> & Look) {
  return <a {...props} className={button(look, className)} />;
}

/** The white plate with an arrow at the end of a row that opens something. */
export function ArrowPlate({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      {...props}
      className={cx(
        "plate base:plate-white grid base:h-7 base:w-11 shrink-0 base:place-items-center base:text-ink",
        className,
      )}
    />
  );
}

/** A cross that closes or removes something, whose size is the one of its className. */
export function CrossButton({
  className,
  ...props
}: Omit<ComponentProps<"button">, "children"> & Labelled) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "grid shrink-0 base:cursor-pointer base:place-items-center hover:text-glow focus-visible:outline-2 focus-visible:outline-glow disabled:pointer-events-none disabled:opacity-40",
        className,
      )}
    >
      <Cross className="size-5" />
    </button>
  );
}
