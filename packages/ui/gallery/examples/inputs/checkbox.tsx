import { useState } from "react";
import { Checkbox } from "../../../src";
import type { Values } from "../../controls";

export const about = "Ticked or not, its text at its side.";

export const controls = { text: "Spectators", disabled: false } as const;

export function Sandbox({ text, disabled }: Values<typeof controls>) {
  return (
    <Checkbox defaultChecked disabled={disabled} className="justify-self-center">
      {text}
    </Checkbox>
  );
}

export function AListOfThem() {
  const [picked, setPicked] = useState(["IN"]);
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-dim">Levels to show</legend>
      {["EZ", "HD", "IN", "AT"].map((level) => (
        <Checkbox
          key={level}
          checked={picked.includes(level)}
          onChange={() =>
            setPicked(
              picked.includes(level) ? picked.filter((each) => each !== level) : [...picked, level],
            )
          }
        >
          {level}
        </Checkbox>
      ))}
    </fieldset>
  );
}

export function WithALongText() {
  return (
    <Checkbox className="max-w-96 items-start text-base">
      Show my plays on the leaderboards, where everyone can watch their replays
    </Checkbox>
  );
}
