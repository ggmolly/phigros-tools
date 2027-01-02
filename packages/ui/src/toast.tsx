"use client";

import {
  type ComponentProps,
  type ReactNode,
  useEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { cx } from "./cx.js";

/** A list of toasts you keep yourself. Leave it in the page, a screen reader tells those added to it. */
export function Toasts({ className, ...props }: ComponentProps<"ul">) {
  return (
    <ul
      aria-live="polite"
      {...props}
      className={cx(
        "base:fixed base:bottom-6 base:left-0 base:z-50 grid base:justify-items-start base:gap-2",
        className,
      )}
    />
  );
}

/** One of them, until its line has run out: onExpire takes it away. Pointing at it or focusing it holds the line. */
export function Toast({
  seconds,
  onExpire,
  className,
  style,
  children,
  ...props
}: ComponentProps<"li"> & { seconds: number; onExpire: () => void }) {
  return (
    <li
      {...props}
      // it waits for the line, then goes back to the side
      style={{ animationDelay: `${seconds}s`, ...style }}
      onAnimationEnd={(event) => event.target === event.currentTarget && onExpire()}
      className={cx(
        "group plate base:plate-black flex animate-leave transition-[translate,opacity] duration-200 ease-out focus-within:[animation-play-state:paused] hover:[animation-play-state:paused] motion-reduce:[--away:0] starting:opacity-0 motion-safe:starting:-translate-x-full base:min-h-9 base:items-center base:gap-3 base:py-1.5 base:ps-5 base:pe-7 before:-left-4",
        className,
      )}
    >
      {children}
      <span
        className="absolute bottom-0 left-0 h-0.5 w-4/5 origin-left animate-expire bg-dim group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused]"
        style={{ animationDuration: `${seconds}s` }}
      />
    </li>
  );
}

type ToastOptions = Omit<
  ComponentProps<typeof Toast>,
  "id" | "children" | "seconds" | "onExpire"
> & {
  seconds?: number;
};
type Told = ToastOptions & { id: number; children: ReactNode };

const NONE: readonly Told[] = [];
let told = NONE;
let count = 0;
const listeners = new Set<() => void>();

function tell(next: readonly Told[]) {
  told = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const remove = (id: number) => tell(told.filter((each) => each.id !== id));

/** Says something in the Toaster for 5 seconds, or `seconds`, from anywhere in the browser: an event, an effect, a fetch. What
 * it returns takes it away sooner. Never call it while rendering, a server has one list for all its visitors. */
export function toast(children: ReactNode, options?: ToastOptions) {
  const id = count++;
  tell([...told, { ...options, id, children }]);
  return () => remove(id);
}

/** Where `toast` shows, over everything, once in the app. */
export function Toaster({
  className,
  ...props
}: Omit<ComponentProps<"ul">, "children" | "ref" | "popover">) {
  const list = useRef<HTMLUListElement>(null);
  const toasts = useSyncExternalStore(
    subscribe,
    () => told,
    () => NONE,
  );
  const last = toasts.at(-1)?.id;
  // what opens last is on top: it opens again at each toast to be over a dialog opened since
  useEffect(() => {
    if (last === undefined) return;
    // browsers from before mid 2023 have no popovers, the list shows in its corner anyway
    list.current?.hidePopover?.();
    list.current?.showPopover?.();
  }, [last]);
  return (
    <Toasts
      {...props}
      ref={list}
      popover="manual"
      className={cx("base:inset-auto base:overflow-visible bg-clear base:text-white", className)}
    >
      {toasts.map(({ id, seconds = 5, ...each }) => (
        <Toast key={id} {...each} seconds={seconds} onExpire={() => remove(id)} />
      ))}
    </Toasts>
  );
}
