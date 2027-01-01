import type { ComponentProps } from "react";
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
  return (
    <span
      {...props}
      className={cx(
        "plate inline-grid base:min-h-5.5 base:min-w-13 base:place-items-center base:px-3 base:text-sm",
        className,
      )}
    />
  );
}

/** Cuts the picture or the video it holds on the slant. Its size is the one of its box. */
export function Cover({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      {...props}
      className={cx(
        // as wide as the cut needs, which follows the height
        "slanted @container-size block shrink-0 overflow-hidden *:upright *:-ms-[12.5cqh] *:h-full *:w-[calc(100cqw+25cqh)] *:max-w-none *:object-cover",
        className,
      )}
    />
  );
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
