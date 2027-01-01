"use client";

import { type ComponentProps, type KeyboardEvent, useState } from "react";
import { cx } from "./cx.js";
import { Input } from "./field.js";
import { Minus, Plus } from "./icons.js";
import { StepButton } from "./slider.js";

const STEPS: Record<string, number> = { ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 };

// 0.1 + 0.2 as 0.3
const tidy = (number: number) => Number(number.toFixed(10));

/** A number typed, or stepped with the arrow keys and the buttons that have a label. It's undefined when the box is
 * empty. */
export function InputNumber({
  value,
  onValueChange,
  min,
  max,
  step = 1,
  locale,
  format,
  minusLabel,
  plusLabel,
  name,
  form,
  className,
  onFocus,
  onBlur,
  onKeyDown,
  ...props
}: Omit<
  ComponentProps<"input">,
  "type" | "value" | "defaultValue" | "onChange" | "min" | "max" | "step"
> & {
  value: number | undefined;
  /** Told when the box is left, on Enter and at each step, within the bounds and on a step from `min`. */
  onValueChange: (value: number | undefined) => void;
  min?: number;
  max?: number;
  step?: number;
  /** The language the number is written in, such as "fr". */
  locale: string;
  /** How it's written until it's edited: its unit, its decimals, as a percentage. */
  format?: Intl.NumberFormatOptions;
  minusLabel?: string;
  plusLabel?: string;
}) {
  const scale = format?.style === "percent" ? 100 : 1;
  const plain = new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: 10 });
  const write = (number?: number) =>
    number === undefined ? "" : plain.format(tidy(number * scale));

  // what's typed while it's edited, forgotten when the value it's typed over isn't there anymore
  const [edit, setEdit] = useState<{ text: string; over?: number }>();
  const typed = edit && (edit.over === value ? edit.text : write(value));

  const read = (text: string) => {
    if (text === write(value)) return value;
    if (!text.trim()) return undefined;
    // the digits and the minus of the language as those of JavaScript
    const digits = [...plain.format(9876543210)].reverse();
    const latin = text
      .replace(/\p{Nd}/gu, (digit) => `${digits.includes(digit) ? digits.indexOf(digit) : digit}`)
      .replace("−", "-")
      .replace(/\s/g, "");
    // "," and "." are both a decimal sign, but for the one that sets thousands apart: 1,234 isn't 1,5
    const group = new Intl.NumberFormat(locale, { useGrouping: "always" })
      .formatToParts(1e6)
      .find(({ type }) => type === "group")?.value;
    const grouped = new RegExp(`^\\D*[1-9]\\d{0,2}(\\${group}\\d{2,3})*\\${group}\\d{3}(?!\\d)`);
    const found = (group && grouped.test(latin) ? latin.replaceAll(group, "") : latin)
      .replace(/[,٫]/, ".")
      .match(/-?[\d.]+/);
    const number = Number(found?.[0]);
    return Number.isFinite(number) ? tidy(number / scale) : value;
  };

  const fit = (number: number) => {
    const start = min ?? 0;
    const stepsTo = (end: number) => tidy((end - start) / step);
    const last = max === undefined ? Infinity : Math.floor(stepsTo(max));
    const steps = Math.min(Math.round(stepsTo(number)), last);
    return tidy(start + (min === undefined ? steps : Math.max(steps, 0)) * step);
  };

  const typesMinus = min === undefined || min < 0;
  const now = typed === undefined ? value : read(typed);
  const stepped = (steps: number) => fit((now ?? 0) + steps * step);
  const change = (next?: number) => {
    if (next !== value) onValueChange(next);
    return next;
  };
  const keep = (next?: number) => setEdit({ text: write(next), over: next });
  const commit = () => change(now === undefined || now === value ? now : fit(now));

  const press = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event);
    if (props.readOnly || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    // the form that Enter sends gets what was typed
    if (event.key === "Enter") return keep(commit());
    const steps = STEPS[event.key];
    const bound = { Home: min, End: max }[event.key];
    if (steps === undefined && bound === undefined) return;
    event.preventDefault();
    keep(change(steps === undefined ? fit(bound ?? 0) : stepped(steps)));
  };

  const button = (steps: number, label?: string) =>
    label && (
      <StepButton
        aria-label={label}
        tabIndex={-1} // the arrow keys do the same
        disabled={props.disabled || props.readOnly || stepped(steps) === now}
        onClick={() => change(stepped(steps))}
        className="h-full w-12"
      >
        {steps < 0 ? <Minus /> : <Plus />}
      </StepButton>
    );

  const shown = typed ?? (value === undefined ? "" : value.toLocaleString(locale, format));
  return (
    <span
      className={cx(
        "flex base:h-10 base:w-full base:gap-3 base:text-center tabular-nums",
        className,
      )}
    >
      {button(-1, minusLabel)}
      <Input
        role="spinbutton"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={now}
        aria-valuetext={shown || undefined}
        // the number keys of iOS have no minus
        inputMode={
          typesMinus ? "text" : Number.isInteger(tidy(step * scale)) ? "numeric" : "decimal"
        }
        autoComplete="off"
        dir="auto"
        form={form}
        {...props}
        value={shown}
        onChange={(event) => setEdit({ text: event.currentTarget.value, over: value })}
        onFocus={(event) => {
          const input = event.currentTarget;
          keep(value);
          // the browser selects it all before its unit goes away
          queueMicrotask(() => input.select());
          onFocus?.(event);
        }}
        onBlur={(event) => {
          commit();
          setEdit(undefined);
          onBlur?.(event);
        }}
        onKeyDown={press}
        className="h-full [text-align:inherit]"
      />
      {button(1, plusLabel)}
      {name && (
        <input
          type="hidden"
          name={name}
          form={form}
          value={value ?? ""}
          disabled={props.disabled}
        />
      )}
    </span>
  );
}
