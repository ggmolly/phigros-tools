"use client";

import type { ComponentProps, KeyboardEvent } from "react";
import { cx } from "./cx.js";
import { Check } from "./icons.js";
import { Overlay, OverlayButton, PANEL, useOverlay } from "./overlay-panel.js";

/** Ties a MenuButton to the MenuList it opens, which comes right after it. */
export const Menu = Overlay;

const itemsOf = (menu: Element) => [
  ...menu.querySelectorAll<HTMLElement>("[role^=menuitem]:not(:disabled)"),
];

const OPENS_MENU = {
  "aria-haspopup": "menu",
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
    const menu = event.currentTarget.popoverTargetElement;
    if (!(menu instanceof HTMLElement) || !/^Arrow(Down|Up)$/.test(event.key)) return;
    event.preventDefault();
    menu.showPopover();
    itemsOf(menu)
      .at(event.key === "ArrowUp" ? -1 : 0)
      ?.focus();
  },
} as const;

/** The props that make any button of a Menu open it. */
export const useMenuButton = () => ({ ...useOverlay().button, ...OPENS_MENU });

export function MenuButton({ onKeyDown, ...props }: ComponentProps<typeof OverlayButton>) {
  return (
    <OverlayButton
      {...OPENS_MENU}
      {...props}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        OPENS_MENU.onKeyDown(event);
      }}
    />
  );
}

/** Where a key leads from the item at `at`, -1 being the menu itself. */
function itemFor(key: string, items: HTMLElement[], at: number) {
  if (key === "Home") return items[0];
  if (key === "End") return items.at(-1);
  if (key === "ArrowUp") return items.at(Math.max(at, 0) - 1);
  const next = [...items.slice(at + 1), ...items.slice(0, at + 1)];
  if (key === "ArrowDown") return next[0];
  // "e" finds "É" too
  return next.find(
    ({ textContent }) =>
      !textContent.trim().charAt(0).localeCompare(key, undefined, { sensitivity: "base" }),
  );
}

/** What can be done, named by the button unless it has an `aria-label`. The arrow keys and letters go through it. */
export function MenuList({
  style,
  className,
  onToggle,
  onKeyDown,
  onClick,
  onPointerMove,
  ...props
}: Omit<ComponentProps<"div">, "id">) {
  const { panel } = useOverlay();
  return (
    <div
      {...panel}
      role="menu"
      tabIndex={-1}
      aria-labelledby={props["aria-label"] ? undefined : panel["aria-labelledby"]}
      {...props}
      style={{ ...panel.style, ...style }}
      onToggle={(event) => {
        onToggle?.(event);
        const menu = event.currentTarget;
        const from = document.activeElement;
        if (event.newState === "closed" || menu.contains(from)) return;
        // opened with the mouse, no item is lit until one is pointed at
        const entered = from?.matches(":focus-visible") ? itemsOf(menu)[0] : menu;
        entered?.focus();
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        // the focus is back on the button when the browser moves it
        if (event.key === "Tab") return event.currentTarget.hidePopover();
        // Space follows a link too, as it presses a button
        if (event.key === " " && event.target instanceof HTMLAnchorElement) {
          event.preventDefault();
          return event.target.click();
        }
        const items = itemsOf(event.currentTarget);
        const at = items.findIndex((item) => item.matches(":focus"));
        const item = itemFor(event.key, items, at);
        if (!item) return;
        event.preventDefault();
        item.focus();
      }}
      // pointing at an item focuses it, so the mouse and the keys never light two of them
      onPointerMove={(event) => {
        onPointerMove?.(event);
        if (event.target instanceof Element)
          event.target.closest<HTMLElement>("[role^=menuitem]")?.focus({ preventScroll: true });
      }}
      onClick={(event) => {
        onClick?.(event);
        if (event.target instanceof Element && event.target.closest("[role=menuitem]"))
          event.currentTarget.hidePopover();
      }}
      className={cx(PANEL, "base:min-w-48 base:px-3 base:py-2 outline-none", className)}
    />
  );
}

const LOOKS = {
  plain: "focus:plate-white focus:text-ink",
  danger: "base:text-red focus:plate-in focus:text-white",
};

const item = (look: keyof typeof LOOKS, className?: string) =>
  cx(
    "plate base:plate-clear flex base:min-h-10 base:w-full base:cursor-pointer base:items-center base:gap-3 base:px-4 base:py-1 base:text-start base:text-lg outline-none disabled:pointer-events-none disabled:opacity-40",
    LOOKS[look],
    className,
  );

/** Something to do, which closes the menu. */
export function MenuItem({
  look = "plain",
  className,
  ...props
}: ComponentProps<"button"> & { look?: keyof typeof LOOKS }) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      {...props}
      className={item(look, className)}
    />
  );
}

/** Somewhere to go. */
export function MenuLink({ className, ...props }: ComponentProps<"a">) {
  return <a role="menuitem" tabIndex={-1} {...props} className={item("plain", className)} />;
}

/** Something on or off, changed in `onClick`. The menu stays open. */
export function MenuCheck({
  checked,
  className,
  children,
  ...props
}: ComponentProps<"button"> & { checked: boolean }) {
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={checked}
      tabIndex={-1}
      {...props}
      className={item("plain", className)}
    >
      <Check className={cx("size-5", !checked && "invisible")} />
      {children}
    </button>
  );
}

/** What an item has at its end, such as its shortcut. */
export function MenuEnd({ className, ...props }: ComponentProps<"span">) {
  return <span {...props} className={cx("base:ms-auto base:ps-4 base:text-sm", className)} />;
}

export function MenuSeparator({ className, ...props }: ComponentProps<"hr">) {
  return <hr {...props} className={cx("base:my-2 base:border-line", className)} />;
}
