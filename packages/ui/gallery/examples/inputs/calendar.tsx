import { useState } from "react";
import { Calendar, Clock } from "../../../src";
import type { Values } from "../../controls";

export const about = "A day to pick in a month, written in any language.";

export const controls = {
  locale: ["en", "fr", "ja", "ar"],
  week: ["Monday", "Sunday"],
} as const;

export function Sandbox({ locale, week }: Values<typeof controls>) {
  const [day, setDay] = useState(new Date());
  return (
    <Calendar
      value={day}
      onValueChange={setDay}
      locale={locale}
      weekStart={week === "Monday" ? 1 : 0}
      label="Day"
      previousLabel="Previous month"
      nextLabel="Next month"
      className="w-full max-w-80 justify-self-center"
    />
  );
}

export function FromToday() {
  const [today] = useState(new Date());
  const [day, setDay] = useState(today);
  return (
    <Calendar
      value={day}
      onValueChange={setDay}
      min={today}
      locale="en"
      label="Day"
      previousLabel="Previous month"
      nextLabel="Next month"
      className="w-full max-w-80"
    />
  );
}

export function WithAClock() {
  const [when, setWhen] = useState(new Date(2027, 0, 1, 22, 30));
  const picked = { value: when, onValueChange: setWhen, locale: "en" };
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <Calendar {...picked} label="Day" previousLabel="Previous month" nextLabel="Next month" />
      <div className="grid content-start gap-4">
        <output className="text-center text-lg">
          {when.toLocaleString("en", { dateStyle: "medium", timeStyle: "short" })}
        </output>
        <Clock {...picked} hourLabel="Hour" minuteLabel="Minute" />
      </div>
    </div>
  );
}
