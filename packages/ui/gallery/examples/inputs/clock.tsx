import { useState } from "react";
import { Clock } from "../../../src";
import type { Values } from "../../controls";

export const about = "An hour and a minute to pick.";

export const controls = { step: { min: 5, max: 30, step: 5, value: 15 } } as const;

export function Sandbox({ step }: Values<typeof controls>) {
  const [when, setWhen] = useState(new Date(2027, 0, 1, 22, 30));
  return (
    <Clock
      value={when}
      onValueChange={setWhen}
      step={step}
      locale="en"
      hourLabel="Hour"
      minuteLabel="Minute"
      className="w-full max-w-96 justify-self-center"
    />
  );
}

export function NotBeforeAnHour() {
  const [when, setWhen] = useState(new Date(2027, 0, 1, 20, 0));
  return (
    <Clock
      value={when}
      onValueChange={setWhen}
      min={new Date(2027, 0, 1, 18, 30)}
      locale="en"
      hourLabel="Hour"
      minuteLabel="Minute"
      className="w-full max-w-96"
    />
  );
}
