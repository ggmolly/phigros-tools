"use client";

import {
  type ComponentProps,
  createContext,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
} from "react";
import { CrossButton } from "./button.js";
import { cx } from "./cx.js";

const TitleContext = createContext<string | undefined>(undefined);

// modal opens it over the page and closes it, open shows it in the page
type Shown = { modal: boolean; open?: never } | { modal?: never; open?: boolean };

/** A popup, named by its DialogTitle. The browser closes it with Escape and gives the focus back: follow it in onClose. */
export function Dialog({
  modal,
  ref,
  className,
  ...props
}: Omit<ComponentProps<"dialog">, "open"> & Shown) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useImperativeHandle(ref, () => dialog.current!);
  useEffect(() => {
    if (modal && !dialog.current!.open) dialog.current!.showModal();
    if (modal === false) dialog.current!.close();
  }, [modal]);
  return (
    <TitleContext value={title}>
      <dialog
        aria-labelledby={title}
        {...props}
        ref={dialog}
        className={cx(
          "base:m-auto base:w-140 base:max-w-[calc(100%-2rem)] base:gap-4 overscroll-contain base:bg-panel base:px-7 base:py-6 base:text-white shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm open:grid",
          // it comes up along the slant and goes back down, where the browser can keep it over the page until then
          "not-open:pointer-events-none opacity-0 transition-[opacity,translate,display,overlay] duration-200 ease-out motion-safe:-translate-x-1.5 motion-safe:translate-y-6 motion-reduce:duration-100 supports-[overlay:auto]:transition-discrete",
          "open:translate-0 open:opacity-100 starting:open:opacity-0 motion-safe:starting:open:-translate-x-1.5 motion-safe:starting:open:translate-y-6",
          "backdrop:opacity-0 backdrop:transition-[opacity,display,overlay] backdrop:duration-200 open:backdrop:opacity-100 starting:open:backdrop:opacity-0 supports-[overlay:auto]:backdrop:transition-discrete",
          className,
        )}
      />
    </TitleContext>
  );
}

/** The title, and a DialogClose at its end. */
export function DialogHead({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cx("flex base:items-center base:justify-between base:gap-4", className)}
    />
  );
}

export function DialogTitle({ className, ...props }: ComponentProps<"h2">) {
  return (
    <h2
      id={useContext(TitleContext)}
      {...props}
      className={cx(
        "flex base:min-w-0 base:items-center base:gap-3 base:text-2xl before:slanted before:h-6 before:w-1.5 before:shrink-0 before:bg-white",
        className,
      )}
    />
  );
}

export function DialogClose({ className, ...props }: ComponentProps<typeof CrossButton>) {
  return (
    <CrossButton
      onClick={(event) => event.currentTarget.closest("dialog")?.close()}
      {...props}
      className={cx("base:size-11", className)}
    />
  );
}

export function DialogText({ className, ...props }: ComponentProps<"p">) {
  return <p {...props} className={cx("base:text-dim", className)} />;
}

export function DialogActions({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cx("flex flex-wrap base:justify-end base:gap-4 base:pt-1", className)}
    />
  );
}
