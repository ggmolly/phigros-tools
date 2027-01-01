import type { ComponentProps } from "react";
import { cx } from "./cx.js";
import type { Labelled } from "./types.js";

// black up to the edge of the screen: the box is square on that side, and its other side is the white stripe
const EDGES = {
  start: "pe-3 before:-start-4 before:border-e-5",
  end: "ps-3 before:-end-4 before:border-s-5",
};

type Edge = { edge?: keyof typeof EDGES };

const edgeButton = (edge: keyof typeof EDGES, className?: string) =>
  cx(
    "plate base:plate-black inline-grid base:h-14 base:w-18 shrink-0 *:[svg]:stroke-[1.25] base:cursor-pointer base:place-items-center before:border-white hover:text-glow",
    EDGES[edge],
    className,
  );

/** The game's black button at an edge of the screen: back, retry, a shortcut. Put it in a box that clips it. */
export function EdgeButton({
  edge = "start",
  className,
  ...props
}: ComponentProps<"button"> & Edge & Labelled) {
  return <button type="button" {...props} className={edgeButton(edge, className)} />;
}

export function EdgeLink({
  edge = "start",
  className,
  ...props
}: ComponentProps<"a"> & Edge & Labelled) {
  return <a {...props} className={edgeButton(edge, className)} />;
}

/** A big white button as the game's Play, side by side in a row. */
export function SideButton({ className, ...props }: ComponentProps<"button"> & Labelled) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "plate base:plate-white inline-grid base:h-18 base:w-28 base:cursor-pointer base:place-items-center base:text-ink hover:before:shadow-glow *:[svg]:size-10",
        className,
      )}
    />
  );
}

/** A small option that stays on, as the song list's Mirror. */
export function ToggleButton({
  pressed,
  className,
  ...props
}: ComponentProps<"button"> & { pressed: boolean }) {
  return (
    <button
      type="button"
      {...props}
      aria-pressed={pressed}
      className={cx(
        "plate base:plate-glass base:min-h-7 base:min-w-18 base:cursor-pointer base:px-4 base:text-dim base:text-sm aria-pressed:plate-white aria-pressed:text-ink",
        className,
      )}
    />
  );
}

/** The dark strip of the song list, its buttons an icon over a word. */
export function Toolbar({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      role="toolbar"
      {...props}
      className={cx(
        "plate base:plate-glass inline-flex max-w-full flex-wrap base:gap-y-2 base:min-h-14 base:items-stretch base:divide-x base:divide-line base:px-4 base:py-2",
        className,
      )}
    />
  );
}

export function ToolbarButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "grid base:cursor-pointer base:justify-items-center base:px-4 base:text-xs hover:text-glow focus-visible:outline-2 focus-visible:outline-glow *:[svg]:size-5",
        className,
      )}
    />
  );
}
