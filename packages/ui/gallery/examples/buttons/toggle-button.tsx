import { useState } from "react";
import { Plus, ToggleButton } from "../../../src";
import type { Values } from "../../controls";

export const about = "An option that stays on, as Mirror in the song list, or a tool of an editor.";

export const controls = { text: "Mirror", look: ["option", "tool"], disabled: false } as const;

export function Sandbox({ text, look, disabled }: Values<typeof controls>) {
  const [on, setOn] = useState(true);
  return (
    <ToggleButton
      pressed={on}
      look={look}
      disabled={disabled}
      onClick={() => setOn(!on)}
      className="justify-self-center"
    >
      {text}
    </ToggleButton>
  );
}

export function Tools() {
  const [tool, setTool] = useState("Tap");
  return (
    <div className="flex flex-wrap gap-1">
      {["Tap", "Drag", "Hold", "Flick"].map((name) => (
        <ToggleButton
          key={name}
          look="tool"
          pressed={name === tool}
          onClick={() => setTool(name)}
          className={name === "Flick" ? "picked-in" : "picked-hd"}
        >
          {name}
        </ToggleButton>
      ))}
      <ToggleButton look="tool" aria-label="Another tool">
        <Plus className="size-4" />
      </ToggleButton>
    </div>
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
