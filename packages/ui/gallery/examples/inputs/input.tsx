import { useState } from "react";
import { Field, FieldHint, FieldLabel, Input, Search } from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about = "A text to type, tied to its label when it's in a Field.";

export const controls = {
  placeholder: "Search a song",
  type: ["text", "search", "email", "password"],
  disabled: false,
} as const;

export function Sandbox({ placeholder, type, disabled }: Values<typeof controls>) {
  return <Input aria-label="Sandbox" placeholder={placeholder} type={type} disabled={disabled} />;
}

export function SearchASong() {
  const [text, setText] = useState("");
  const found = SONGS.filter((song) => song.name.toLowerCase().includes(text.toLowerCase()));
  return (
    <div className="grid gap-3">
      <div className="relative">
        <Input
          type="search"
          aria-label="Song"
          placeholder="Glaciaxion"
          value={text}
          onChange={(event) => setText(event.currentTarget.value)}
          className="ps-11"
        />
        <Search className="pointer-events-none absolute start-3 top-2.5 size-5 text-dim" />
      </div>
      <p role="status" className="text-dim">
        {found.map((song) => song.name).join(", ") || "No song has that name"}
      </p>
    </div>
  );
}

export function NotValid() {
  const [name, setName] = useState("no spaces here");
  const wrong = name.includes(" ");
  return (
    <Field>
      <FieldLabel>Name</FieldLabel>
      <Input
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
        aria-invalid={wrong}
      />
      <FieldHint className={wrong ? "text-red" : ""}>
        {wrong ? "A name can't have spaces" : "That name is free"}
      </FieldHint>
    </Field>
  );
}

export function Sizes() {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Input
        aria-label="Code"
        placeholder="1234"
        inputMode="numeric"
        maxLength={4}
        className="h-8 w-20 text-center"
      />
      <Input aria-label="Name" placeholder="Name" className="w-48" />
      <Input aria-label="Title" placeholder="Title" className="h-14 flex-1 text-2xl" />
    </div>
  );
}
