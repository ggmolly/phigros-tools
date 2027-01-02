import { useState } from "react";
import { Field, FieldHint, FieldLabel, Input, Select, Setting, Settings } from "../../../src";
import type { Values } from "../../controls";

export const about = "One of many choices, in the browser's own list.";

export const controls = { disabled: false } as const;

export function Sandbox({ disabled }: Values<typeof controls>) {
  return (
    <Select aria-label="Style" disabled={disabled} className="justify-self-center">
      <option>osu</option>
      <option>etterna</option>
      <option>Quaver</option>
    </Select>
  );
}

export function InASetting() {
  const [style, setStyle] = useState("osu");
  return (
    <Settings>
      <Setting>
        <FieldLabel className="flex-1">Style</FieldLabel>
        <Select value={style} onChange={(event) => setStyle(event.currentTarget.value)}>
          <option>osu</option>
          <option>etterna</option>
        </Select>
        <FieldHint className="w-full">How the bar looks</FieldHint>
      </Setting>
    </Settings>
  );
}

export function BesideAnInput() {
  return (
    <div className="flex flex-wrap gap-3">
      <Input type="search" aria-label="Search" placeholder="Search" className="w-56" />
      <Select look="box" aria-label="Chapter" className="w-48">
        <option>All chapters</option>
        <option>Legacy</option>
        <option>Chapter EX-Rising Sun Traxx</option>
      </Select>
    </div>
  );
}

export function InGroups() {
  return (
    <Field>
      <FieldLabel>Song</FieldLabel>
      <Select>
        <optgroup label="Single">
          <option>Glaciaxion</option>
          <option>Credits</option>
        </optgroup>
        <optgroup label="Legacy">
          <option>Igallta</option>
          <option>Distorted Fate</option>
        </optgroup>
      </Select>
    </Field>
  );
}
