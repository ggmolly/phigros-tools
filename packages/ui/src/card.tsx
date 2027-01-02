import type { ComponentProps } from "react";
import { cx } from "./cx.js";

/** Cards, two abreast once both stay wide enough for what they show beside their text. Each is in an `<li>`. */
export function Cards({ className, ...props }: ComponentProps<"ul">) {
  return (
    <ul
      {...props}
      className={cx(
        "grid base:grid-cols-[repeat(auto-fit,minmax(min(100%,40rem),1fr))] base:gap-4.5 *:grid",
        className,
      )}
    />
  );
}

/** What something shows beside what's said of it, over it where there's no room. */
export function Card({ className, ...props }: ComponentProps<"article">) {
  return (
    <div className="@container grid">
      <article
        {...props}
        className={cx(
          "relative flex min-w-0 flex-col base:gap-4 base:bg-black/45 base:px-4 base:py-4 transition-colors has-[[data-card-link]:hover]:bg-black/65 sm:base:px-7 sm:base:py-5 @2xl:flex-row @2xl:items-center @2xl:base:gap-5",
          className,
        )}
      />
    </div>
  );
}

/** The picture or the video of a Card. */
export function CardMedia({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cx("@2xl:base:w-2/5 @2xl:shrink-0", className)} />;
}

/** What a Card says: its title, its text, what to do. */
export function CardBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cx("grid min-w-0 flex-1 base:content-start base:gap-2 self-stretch", className)}
    />
  );
}

/** The link in the title of a Card: the whole card leads where it does. Anything else to press in it is `relative z-1`. */
export function CardLink({ className, ...props }: ComponentProps<"a">) {
  return (
    <a
      data-card-link
      {...props}
      className={cx(
        "after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-glow focus-visible:after:outline-offset-3",
        className,
      )}
    />
  );
}
