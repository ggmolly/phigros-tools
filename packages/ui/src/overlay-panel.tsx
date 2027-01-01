"use client";

import { type ComponentProps, createContext, type ToggleEvent, useContext } from "react";
import { Button } from "./button.js";
import { cx } from "./cx.js";
import { useFloating } from "./floating.js";

const OverlayContext = createContext<ReturnType<typeof useFloating> | undefined>(undefined);

/** Ties a button to the panel it opens. Put the OverlayPanel right after its OverlayButton. */
export function Overlay(props: Pick<ComponentProps<"div">, "children">) {
  return <OverlayContext value={useFloating()} {...props} />;
}

// the browser only does it when the panel isn't inside another one, whose handler React calls too
function giveFocusBack({ newState, target, currentTarget }: ToggleEvent<HTMLElement>) {
  if (target !== currentTarget || newState !== "closed") return;
  if (currentTarget.contains(document.activeElement))
    document.querySelector<HTMLElement>(`[popovertarget="${currentTarget.id}"]`)?.focus();
}

function useTie() {
  const overlay = useContext(OverlayContext);
  if (!overlay) throw new Error("This has to be in an Overlay or a Menu");
  return overlay;
}

/** The props that make any button of an Overlay open it, and any element its panel. */
export function useOverlay() {
  const { id, anchored, floating } = useTie();
  return {
    button: { id: `${id}-button`, popoverTarget: id, style: anchored() },
    panel: {
      id,
      popover: "auto",
      "aria-labelledby": `${id}-button`,
      style: floating,
      onBeforeToggle: giveFocusBack,
    },
  } as const;
}

export function OverlayButton({
  style,
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, "id">) {
  const { anchored } = useTie();
  const { button } = useOverlay();
  return (
    <Button
      {...button}
      {...props}
      style={anchored(style)}
      className={cx("has-[+:popover-open]:plate-white has-[+:popover-open]:text-ink", className)}
    />
  );
}

/** How what opens beside a button looks. */
export const PANEL =
  "floating base:max-h-[40dvh] base:bg-panel base:text-white shadow-2xl forced-colors:border";

/** What the button opens beside it, named by the button unless it has an `aria-label`. Escape and a click elsewhere
 * close it. */
export function OverlayPanel({ style, className, ...props }: Omit<ComponentProps<"div">, "id">) {
  const { panel } = useOverlay();
  return (
    // biome-ignore lint/a11y/useSemanticElements: what's inside isn't always a form
    <div
      role="group"
      {...panel}
      aria-labelledby={props["aria-label"] ? undefined : panel["aria-labelledby"]}
      {...props}
      style={{ ...panel.style, ...style }}
      className={cx(PANEL, "base:gap-4 base:px-6 base:py-5 open:grid", className)}
    />
  );
}

/** A button inside the panel that closes it, after its own `onClick`. */
export function OverlayClose({ onClick, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      {...props}
      onClick={(event) => {
        onClick?.(event);
        event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
      }}
    />
  );
}
