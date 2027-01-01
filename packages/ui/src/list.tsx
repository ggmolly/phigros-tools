import type { ComponentProps } from "react";
import { cx } from "./cx.js";
import { Icon } from "./icons.js";

/** Rows going down the slant. It scrolls along it once className gives it a height, which a long one needs. */
export function List({ className, ...props }: ComponentProps<"ul">) {
  return (
    <ul
      {...props}
      className={cx("slanted grid auto-rows-max grid-cols-1 base:gap-2 overflow-y-auto", className)}
    />
  );
}

export function ListItem({ className, ...props }: ComponentProps<"li">) {
  return (
    <li
      {...props}
      className={cx("base:bg-fill has-[[aria-current=true]]:bg-white/18", className)}
    />
  );
}

const ROW = "upright flex base:min-h-12 base:items-center base:gap-4 base:px-6";
const PRESS =
  "block w-full cursor-pointer text-start hover:bg-fill focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-glow";

/** What a ListItem shows. */
export function ListRow({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cx(ROW, className)} />;
}

/** The same where the whole row is a button. */
export function ListButton({ className, children, ...props }: ComponentProps<"button">) {
  return (
    <button type="button" {...props} className={PRESS}>
      <span className={cx(ROW, className)}>{children}</span>
    </button>
  );
}

export function ListLink({ className, children, ...props }: ComponentProps<"a">) {
  return (
    <a {...props} className={PRESS}>
      <span className={cx(ROW, className)}>{children}</span>
    </a>
  );
}

/** What's shown when there's nothing: an icon, a sentence, a button. */
export function Empty({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cx(
        "grid base:place-content-center base:justify-items-center base:gap-4 base:py-8 base:text-center base:text-dim base:text-lg *:[svg]:size-14",
        className,
      )}
    />
  );
}

/** Turns while something loads. Its children say so to a screen reader. */
export function Spinner({ className, children, ...props }: ComponentProps<"span">) {
  return (
    <span role="status" {...props} className={cx("inline-block base:size-9", className)}>
      <Icon strokeWidth={2} className="size-full animate-spin motion-reduce:animate-pulse">
        <path d="M21 12a9 9 0 1 1-6.2-8.6" />
      </Icon>
      <span className="sr-only">{children}</span>
    </span>
  );
}

/** Pictures side by side, as many as there's room for. */
export function Gallery({ className, ...props }: ComponentProps<"ul">) {
  return (
    <ul
      {...props}
      className={cx(
        "grid base:grid-cols-[repeat(auto-fill,minmax(13.75rem,1fr))] base:gap-3",
        className,
      )}
    />
  );
}

const CARD =
  "relative block base:aspect-video base:w-full base:cursor-pointer overflow-hidden base:bg-glass focus-visible:outline-2 focus-visible:outline-glow focus-visible:outline-offset-2 *:[img]:size-full *:[img]:object-cover";

export function GalleryButton({ className, ...props }: ComponentProps<"button">) {
  return <button type="button" {...props} className={cx(CARD, className)} />;
}

export function GalleryLink({ className, ...props }: ComponentProps<"a">) {
  return <a {...props} className={cx(CARD, className)} />;
}
