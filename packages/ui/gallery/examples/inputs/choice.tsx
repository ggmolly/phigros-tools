import { useState } from "react";
import { Choice, ChoiceGroup, Cover } from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about = "Anything to pick one of: levels, covers, colors. Segments are made of it.";

export const controls = { disabled: false } as const;

export function Sandbox({ disabled }: Values<typeof controls>) {
  const [picked, setPicked] = useState(1);
  return (
    <ChoiceGroup aria-label="Players" className="flex justify-center gap-2">
      {[1, 2, 4, 8].map((count) => (
        <Choice
          key={count}
          checked={count === picked}
          disabled={disabled}
          onChange={() => setPicked(count)}
          className="size-14 plate-fill text-xl"
        >
          {count}
        </Choice>
      ))}
    </ChoiceGroup>
  );
}

export function Levels() {
  const [level, setLevel] = useState("IN");
  const levels = [
    { name: "EZ", value: 1, color: "plate-ez" },
    { name: "HD", value: 6, color: "plate-hd" },
    { name: "IN", value: 12, color: "plate-in" },
  ];
  return (
    <ChoiceGroup aria-label="Level" className="flex gap-2">
      {levels.map(({ name, value, color }) => (
        <Choice
          key={name}
          checked={name === level}
          onChange={() => setLevel(name)}
          className={`h-16 w-20 content-center ${color}`}
        >
          <span className="text-2xl leading-none">{value}</span>
          <span className="text-xs">{name}</span>
        </Choice>
      ))}
    </ChoiceGroup>
  );
}

export function Songs() {
  const [song, setSong] = useState("Glaciaxion");
  return (
    <ChoiceGroup aria-label="Song" className="grid gap-2 sm:grid-cols-2">
      {SONGS.map(({ name, cover }) => (
        <Choice
          key={name}
          checked={name === song}
          onChange={() => setSong(name)}
          className="grid-cols-[auto_1fr] justify-items-start gap-4 pe-5 plate-fill"
        >
          <Cover className="h-12 w-22">
            <img src={cover} alt="" />
          </Cover>
          {name}
        </Choice>
      ))}
    </ChoiceGroup>
  );
}
