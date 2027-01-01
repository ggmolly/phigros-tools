"use client";

import {
  type AriaAttributes,
  type ComponentProps,
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
} from "react";
import { cx } from "./cx.js";

const FieldContext = createContext<
  { id: string; invalid: boolean; setInvalid: (invalid: boolean) => void } | undefined
>(undefined);

/** What ties a control to the label, the hint and the error of the field it's in, unless it has a name of its own. */
export function useField(named: Pick<AriaAttributes, "aria-label" | "aria-labelledby">) {
  const field = useContext(FieldContext);
  if (!field || named["aria-label"] || named["aria-labelledby"]) return {};
  const { id, invalid } = field;
  return {
    id,
    "aria-labelledby": `${id}-label`,
    "aria-describedby": invalid ? `${id}-error ${id}-hint` : `${id}-hint`,
    "aria-invalid": invalid || undefined,
  };
}

function FieldBox(props: ComponentProps<"div">) {
  const id = useId();
  const [invalid, setInvalid] = useState(false);
  return (
    <FieldContext value={{ id, invalid, setInvalid }}>
      <div {...props} />
    </FieldContext>
  );
}

/** A control of a form beside its label, under it where there's no room. */
export function Field({ className, ...props }: ComponentProps<"div">) {
  return (
    <FieldBox
      {...props}
      className={cx(
        "grid base:items-center base:gap-x-4 base:gap-y-1 sm:base:grid-cols-[1fr_2fr] sm:base:*:not-first:col-start-2",
        className,
      )}
    />
  );
}

/** A row of settings: what it is at its start, what changes it at its end. */
export function Setting({ className, ...props }: ComponentProps<"div">) {
  return (
    <FieldBox
      {...props}
      className={cx("flex flex-wrap base:items-center base:gap-x-4 base:gap-y-1", className)}
    />
  );
}

export function FieldLabel({ className, ...props }: ComponentProps<"label">) {
  const field = useContext(FieldContext)?.id;
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is the one of its field
    <label
      htmlFor={field}
      id={field && `${field}-label`}
      {...props}
      className={cx("base:text-lg", className)}
    />
  );
}

export function FieldHint({ className, ...props }: ComponentProps<"p">) {
  const field = useContext(FieldContext)?.id;
  return (
    <p
      id={field && `${field}-hint`}
      {...props}
      className={cx("base:text-dim base:text-sm", className)}
    />
  );
}

/** What's wrong with the control of its field, which it marks as invalid while it's there. A screen reader says it as it
 * shows, then with the control. */
export function FieldError({ className, ...props }: ComponentProps<"p">) {
  const field = useContext(FieldContext);
  const setInvalid = field?.setInvalid;
  useEffect(() => {
    setInvalid?.(true);
    return () => setInvalid?.(false);
  }, [setInvalid]);
  return (
    <p
      role="alert"
      id={field && `${field.id}-error`}
      {...props}
      className={cx("base:text-red base:text-sm", className)}
    />
  );
}

/** How a box one types in looks, whatever its height. */
export const INPUT =
  "base:w-full base:min-w-0 border base:border-white/80 base:bg-black/60 base:px-3.5 outline-none placeholder:text-dim hover:bg-black/75 focus:border-white focus:shadow-glow focus:ring-1 focus:ring-white aria-invalid:border-red aria-invalid:ring-red disabled:opacity-40";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input {...useField(props)} {...props} className={cx(INPUT, "base:h-10", className)} />;
}
