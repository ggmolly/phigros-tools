import type { ComponentProps } from "react";
import { cx } from "./cx.js";

/** A player: their Avatar, PlayerName, PlayerNumber and a Plate per role. */
export function Player({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      {...props}
      className={cx(
        "inline-flex base:max-w-full flex-wrap base:items-center base:gap-x-2 *:[img]:me-1.5 base:gap-y-1",
        className,
      )}
    />
  );
}

export function Avatar({ className, alt = "", ...props }: ComponentProps<"img">) {
  return (
    <img {...props} alt={alt} className={cx("base:size-12 shrink-0 object-cover", className)} />
  );
}

export function PlayerName({ className, ...props }: ComponentProps<"span">) {
  return <span {...props} className={cx("base:min-w-0 truncate base:text-3xl", className)} />;
}

export function PlayerNumber({ className, ...props }: ComponentProps<"span">) {
  return <span {...props} className={cx("base:text-2xl base:text-dim", className)} />;
}
