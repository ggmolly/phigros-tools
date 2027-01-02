import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx.js";

/** The slanted glass other things are put on. */
export function Bar({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cx(
        "plate base:plate-fill flex base:min-h-12 base:items-center base:gap-4 base:px-6",
        className,
      )}
    />
  );
}

/** An icon on its own plate, at the start of a Bar or of a row. */
export function Badge({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      {...props}
      className={cx(
        "plate base:plate-fill base:-ms-6 grid base:min-h-12 base:w-14 shrink-0 base:place-items-center self-stretch",
        className,
      )}
    />
  );
}

/** A word on a small plate: a level, a role. Its color is a plate-* class. */
export function Plate({ className, ...props }: ComponentProps<"span">) {
  return <span {...props} className={cx("plate tag", className)} />;
}

/** Cuts the picture or the video it holds on the slant. Its size is the one of its box. */
export function Cover({ className, ...props }: ComponentProps<"span">) {
  return <span {...props} className={cx("cover", className)} />;
}

/** A faded picture behind a page. */
export function Backdrop({ className, alt = "", ...props }: ComponentProps<"img">) {
  return (
    <img
      {...props}
      alt={alt}
      className={cx(
        "pointer-events-none base:absolute base:inset-0 base:-z-1 base:size-full object-cover base:opacity-30",
        className,
      )}
    />
  );
}

/** A title, a line, and what there's to say about it at its end. */
export function Header({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cx("flex base:items-center base:gap-3", className)} />;
}

export function HeaderIcon({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      {...props}
      className={cx(
        "plate base:plate-white grid base:h-7 base:w-10 shrink-0 base:place-items-center base:text-ink *:[svg]:size-5",
        className,
      )}
    />
  );
}

type Level = 1 | 2 | 3 | 4 | 5 | 6;

export function HeaderTitle({
  level = 2,
  className,
  ...props
}: ComponentProps<"h2"> & { level?: Level }) {
  const Heading = `h${level}` as const;
  return <Heading {...props} className={cx("base:wrap-break-word base:text-2xl", className)} />;
}

export function HeaderLine({ className, ...props }: ComponentProps<"span">) {
  return (
    <span {...props} className={cx("base:h-px base:min-w-4 base:flex-1 base:bg-line", className)} />
  );
}

export function HeaderNote({ className, ...props }: ComponentProps<"span">) {
  return <span {...props} className={cx("base:text-dim", className)} />;
}

type Titled =
  | { title: ReactNode; level?: Level; note?: ReactNode; end?: ReactNode }
  | { title?: undefined; level?: never; note?: never; end?: never };

/** A part of a page on its glass, under a Header: its title, a note about it, and what there's to do at its end. */
export function Section({
  title,
  level,
  note,
  end,
  className,
  children,
  ...props
}: Omit<ComponentProps<"section">, "title"> & Titled) {
  return (
    <section
      {...props}
      className={cx(
        "min-w-0 base:bg-black/45 base:px-4 base:py-4 sm:base:px-7 sm:base:py-5",
        className,
      )}
    >
      {title && (
        <Header className="mb-4 flex-wrap gap-y-2">
          <HeaderTitle level={level}>{title}</HeaderTitle>
          {note !== undefined && <HeaderNote>{note}</HeaderNote>}
          <HeaderLine />
          {end}
        </Header>
      )}
      {children}
    </section>
  );
}

const ALERTS = {
  info: "before:bg-glow",
  success: "base:text-green before:bg-green",
  warning: "base:text-perfect before:bg-gold",
  danger: "base:text-red before:bg-in",
};

/** Something to know before going on, where it matters in the page. One that shows up after what the player did takes
 * `role="alert"`, for a screen reader to say it at once. */
export function Alert({
  look = "warning",
  className,
  ...props
}: ComponentProps<"div"> & { look?: keyof typeof ALERTS }) {
  return (
    <div
      {...props}
      className={cx(
        "base:wrap-anywhere base:relative base:ps-5 before:slanted before:absolute before:inset-y-0 before:start-1 before:w-1 before:forced-color-adjust-none",
        ALERTS[look],
        className,
      )}
    />
  );
}

/** Numbers and facts on plates, side by side. */
export function Stats({ className, ...props }: ComponentProps<"dl">) {
  return <dl {...props} className={cx("flex flex-wrap base:gap-2", className)} />;
}

export function Stat({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cx(
        "plate base:plate-fill flex base:min-w-28 base:flex-1 flex-col-reverse base:px-5 base:py-0.5 base:text-center",
        className,
      )}
    />
  );
}

/** What the number is: written before its StatValue, shown under it. */
export function StatLabel({ className, ...props }: ComponentProps<"dt">) {
  return <dt {...props} className={cx("base:text-dim base:text-xs", className)} />;
}

export function StatValue({ className, ...props }: ComponentProps<"dd">) {
  return <dd {...props} className={cx("leading-tight", className)} />;
}

/** Things to do, an icon over a word each. */
export function Tiles({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cx("flex flex-wrap base:gap-2 base:px-2", className)} />;
}

export function Tile({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "plate base:plate-fill grid base:min-h-22 base:min-w-28 base:flex-1 base:cursor-pointer base:place-content-center base:justify-items-center base:gap-1.5 base:px-4 base:py-3 hover:before:bg-white/20 disabled:opacity-40 *:[svg]:size-7",
        className,
      )}
    />
  );
}
