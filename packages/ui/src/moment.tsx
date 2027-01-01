"use client";

import { type ComponentProps, useState } from "react";
import { Choice, ChoiceGroup } from "./choice.js";
import { cx } from "./cx.js";
import { ChevronLeft, ChevronRight } from "./icons.js";

type Picked = {
  value: Date;
  onValueChange: (value: Date) => void;
  /** nothing before it can be picked */
  min?: Date;
  /** the language dates are written in, such as "fr" */
  locale: string;
};

type Box = Omit<ComponentProps<"div">, "children">;

const day = (date: Date, by = 0) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + by);
const range = (length: number) => Array.from({ length }, (_, index) => index);

const ARROW =
  "grid size-8 cursor-pointer place-items-center hover:text-glow focus-visible:outline-2 focus-visible:outline-glow disabled:cursor-default disabled:opacity-30";
const OPTION = "base:min-h-7 base:plate-clear hover:text-glow";

/** A month to pick a day in. The time of `value` stays as it is. */
export function Calendar({
  value,
  onValueChange,
  min,
  locale,
  weekStart = 1,
  label,
  previousLabel,
  nextLabel,
  className,
  ...props
}: Box &
  Picked & {
    /** the first day of a week, 0 being Sunday */
    weekStart?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
    label: string;
    previousLabel: string;
    nextLabel: string;
  }) {
  const [month, setMonth] = useState(() => new Date(value.getFullYear(), value.getMonth()));
  const write = (date: Date, options: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString(locale, options);
  const turn = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by));
  const before = (month.getDay() - weekStart + 7) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return (
    <div {...props} className={cx("grid base:gap-1", className)}>
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label={previousLabel}
          disabled={min && month <= min}
          onClick={() => turn(-1)}
          className={ARROW}
        >
          <ChevronLeft />
        </button>
        <span aria-live="polite" className="text-lg">
          {write(month, { month: "long", year: "numeric" })}
        </span>
        <button type="button" aria-label={nextLabel} onClick={() => turn(1)} className={ARROW}>
          <ChevronRight />
        </button>
      </div>
      <div aria-hidden="true" className="grid grid-cols-7 text-center text-dim text-xs">
        {range(7).map((index) => (
          <span key={index}>{write(day(month, index - before), { weekday: "short" })}</span>
        ))}
      </div>
      <ChoiceGroup aria-label={label} className="grid grid-cols-7 gap-y-0.5">
        {range(days).map((index) => {
          const date = day(month, index);
          return (
            <Choice
              key={index}
              aria-label={write(date, { dateStyle: "full" })}
              checked={day(value).getTime() === date.getTime()}
              disabled={min && date < day(min)}
              onChange={() =>
                onValueChange(new Date(date.setHours(value.getHours(), value.getMinutes())))
              }
              className={cx(OPTION, index === 0 && STARTS[before])}
            >
              {index + 1}
            </Choice>
          );
        })}
      </ChoiceGroup>
    </div>
  );
}

// the column of the first day of a month
const STARTS = [
  "col-start-1",
  "col-start-2",
  "col-start-3",
  "col-start-4",
  "col-start-5",
  "col-start-6",
  "col-start-7",
];

/** An hour and a minute to pick, every `step` minutes. The day of `value` stays as it is. */
export function Clock({
  value,
  onValueChange,
  min,
  locale,
  step = 15,
  hourLabel,
  minuteLabel,
  className,
  ...props
}: Box & Picked & { step?: number; hourLabel: string; minuteLabel: string }) {
  const at = (hour: number, minute: number) =>
    new Date(new Date(value).setHours(hour, minute, 0, 0));
  const number = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 });
  const pick = (date: Date) => onValueChange(min && date < min ? min : date);
  return (
    <div {...props} className={cx("grid base:gap-3", className)}>
      <ChoiceGroup aria-label={hourLabel} className="grid grid-cols-6 gap-y-2">
        {range(24).map((hour) => (
          <Choice
            key={hour}
            checked={value.getHours() === hour}
            disabled={min && at(hour, 59) < min}
            onChange={() => pick(at(hour, value.getMinutes()))}
            className={OPTION}
          >
            {number.format(hour)}
          </Choice>
        ))}
      </ChoiceGroup>
      <ChoiceGroup aria-label={minuteLabel} className="flex">
        {range(Math.floor(60 / step)).map((index) => (
          <Choice
            key={index}
            checked={value.getMinutes() === index * step}
            disabled={min && at(value.getHours(), index * step) < min}
            onChange={() => pick(at(value.getHours(), index * step))}
            className={cx(OPTION, "flex-1")}
          >
            :{number.format(index * step)}
          </Choice>
        ))}
      </ChoiceGroup>
    </div>
  );
}
