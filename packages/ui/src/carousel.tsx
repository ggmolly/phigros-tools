"use client";

import { type ComponentProps, type ReactNode, useRef } from "react";
import { cx } from "./cx.js";
import type { Labelled } from "./types.js";

const STEP = 80; // px a finger moves for the next card

/** Slanted cards side by side, the one of `index` open in the middle: dragging or the arrow keys open another. */
export function Carousel({
  index,
  onIndexChange,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { index: number; onIndexChange: (index: number) => void } & Labelled) {
  const list = useRef<HTMLUListElement>(null);
  const drag = useRef({ x: 0, index, moved: false });
  const open = (next: number) => {
    const cards = list.current!.children;
    const at = Math.max(0, Math.min(cards.length - 1, next));
    if (at !== index) onIndexChange(at);
    return cards[at];
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: what it groups is no form
    <div
      role="group"
      {...props}
      className={cx("base:h-70 touch-pan-y select-none overflow-hidden", className)}
      onKeyDown={(event) => {
        const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!by) return;
        event.preventDefault();
        open(index + by)
          ?.querySelector<HTMLElement>("button, a")
          ?.focus({ preventScroll: true });
      }}
      onPointerDown={(event) => {
        drag.current = { x: event.clientX, index, moved: false };
      }}
      onPointerMove={(event) => {
        const by = Math.round((drag.current.x - event.clientX) / STEP);
        if (!event.buttons || (!by && !drag.current.moved)) return;
        drag.current.moved = true;
        open(drag.current.index + by);
      }}
      onDragStart={(event) => event.preventDefault()}
      // letting go of a drag isn't a click on the card under it, a click of the keyboard has no detail
      onClickCapture={(event) => {
        if (!event.detail || !drag.current.moved) return;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <ul
        ref={list}
        className="slanted flex h-full translate-x-[calc(50%-var(--open)/2-var(--at)*(var(--narrow)+var(--gap)))] gap-(--gap) transition-[translate] duration-300 [--gap:0.75rem] [--narrow:4.5rem] [--open:min(25rem,70%)] motion-reduce:transition-none"
        style={{ "--at": index }}
      >
        {children}
      </ul>
    </div>
  );
}

const CARD =
  "@container-size relative block base:size-full base:cursor-pointer overflow-hidden brightness-50 transition-[filter] duration-300 hover:brightness-75 focus-visible:outline-2 focus-visible:outline-glow focus-visible:-outline-offset-2 current:brightness-100 *:[img]:upright *:[img]:absolute *:[img]:top-0 *:[img]:left-1/2 *:[img]:h-full *:[img]:w-[calc(100cqw+25cqh)] *:[img]:min-w-[calc(100cqh*1.6)] *:[img]:max-w-none *:[img]:-translate-x-1/2 *:[img]:object-cover";

function Place({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <li
      className={cx(
        "shrink-0 transition-[width] duration-300 motion-reduce:transition-none",
        open ? "w-(--open)" : "w-(--narrow)",
      )}
    >
      {children}
    </li>
  );
}

/** A card, named by the picture it holds. */
export function CarouselCard({
  open,
  className,
  ...props
}: ComponentProps<"button"> & { open: boolean }) {
  return (
    <Place open={open}>
      <button type="button" aria-current={open} {...props} className={cx(CARD, className)} />
    </Place>
  );
}

/** A card that leads somewhere. To open it first, its onClick prevents the default until it's `open`. */
export function CarouselLink({
  open,
  className,
  ...props
}: ComponentProps<"a"> & { open: boolean }) {
  return (
    <Place open={open}>
      <a aria-current={open} {...props} className={cx(CARD, className)} />
    </Place>
  );
}
