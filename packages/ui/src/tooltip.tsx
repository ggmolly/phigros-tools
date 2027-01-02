"use client";

import {
  type ComponentProps,
  cloneElement,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { cx } from "./cx.js";
import { useFloating } from "./floating.js";

/** A few words over the one control it holds, when the mouse stays on it or the keyboard reaches it. They describe it for a
 * screen reader, or name it with `labels`, for an icon alone. Touch screens never show them, and neither does a disabled
 * control: give it `aria-disabled` instead. */
export function Tooltip({
  text,
  labels = false,
  children,
  onToggle,
  className,
  ...props
}: Omit<ComponentProps<"span">, "id"> & {
  text: ReactNode;
  labels?: boolean;
  children: ReactElement<HTMLAttributes<HTMLElement>>;
}) {
  const { id, anchored, floating } = useFloating();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const byKeyboard = useRef(false);
  const [shown, setShown] = useState(false);

  const turn = (on: boolean, wait = 0) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(setShown, wait, on);
  };
  const leave = () => byKeyboard.current || turn(false, 150);

  // it listens to the element after it: what a control does with handlers given as props is its own business
  useEffect(() => {
    const control = document.getElementById(id)?.nextElementSibling;
    if (!(control instanceof HTMLElement)) return;
    const listening = new AbortController();
    const { signal } = listening;
    const reach = () => {
      byKeyboard.current = true;
      turn(true);
    };
    const close = () => {
      byKeyboard.current = false;
      turn(false);
    };
    control.addEventListener(
      "pointerenter",
      (event) => event.pointerType !== "touch" && turn(true, 400),
      { signal },
    );
    control.addEventListener("pointerleave", leave, { signal });
    control.addEventListener("pointerdown", close, { signal });
    control.addEventListener("focusout", close, { signal });
    // a box to type in is always :focus-visible, so only Tab tells it's reached with the keyboard
    control.addEventListener(
      "focusin",
      ({ target }) =>
        target instanceof Element &&
        target.matches(":focus-visible:not(input, textarea)") &&
        reach(),
      { signal },
    );
    control.addEventListener("keyup", ({ key }) => key === "Tab" && reach(), { signal });
    return () => listening.abort();
  });

  useEffect(() => {
    if (!shown) return;
    const tip = document.getElementById(id);
    // prevented, Escape closes the tip and not the dialog it's in
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      clearTimeout(timer.current);
      setShown(false);
    };
    tip?.showPopover?.();
    document.addEventListener("keydown", onKeyDown);
    return () => {
      tip?.hidePopover?.();
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [shown, id]);

  const own = children.props;
  return (
    <>
      <span
        role="tooltip"
        popover="hint"
        {...props}
        id={id}
        style={{ ...props.style, ...floating }}
        onPointerEnter={() => turn(true)}
        onPointerLeave={leave}
        onToggle={(event) => {
          onToggle?.(event);
          if (event.newState === "closed") setShown(false);
        }}
        className={cx(
          // upright even where a parent leans what it holds: nothing around it bends what floats
          "floating plate base:plate-panel transform-none! bg-clear base:mx-2.5 base:max-w-64 overflow-visible base:w-max wrap-anywhere base:px-4 base:py-1.5 base:text-balance base:text-center base:text-sm base:text-white base:[position-area:block-start] before:border before:border-line",
          className,
        )}
      >
        {text}
      </span>
      {cloneElement(children, {
        ...(labels
          ? { "aria-labelledby": id }
          : { "aria-describedby": cx(own["aria-describedby"], id) }),
        style: anchored(own.style),
      })}
    </>
  );
}
