import { useState } from "react";
import { ToggleButton } from "../../../src";
import type { Values } from "../../controls";

export const about = "A small option that stays on, as Mirror in the song list.";

export const controls = { text: "Mirror", disabled: false } as const;

export function Sandbox({ text, disabled }: Values<typeof controls>) {
  const [on, setOn] = useState(true);
  return (
    <ToggleButton
      pressed={on}
      disabled={disabled}
      onClick={() => setOn(!on)}
      className="justify-self-center disabled:opacity-40"
    >
      {text}
    </ToggleButton>
  );
}

export function SeveralAtOnce() {
  const [on, setOn] = useState(["Mirror"]);
  const toggle = (name: string) =>
    setOn(on.includes(name) ? on.filter((each) => each !== name) : [...on, name]);
  return (
    <div className="flex flex-wrap gap-1">
      {["Mirror", "Practice", "Autoplay"].map((name) => (
        <ToggleButton key={name} pressed={on.includes(name)} onClick={() => toggle(name)}>
          {name}
        </ToggleButton>
      ))}
    </div>
  );
}
