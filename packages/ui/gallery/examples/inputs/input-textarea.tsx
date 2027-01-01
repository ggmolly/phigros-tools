import { useState } from "react";
import {
  Button,
  Field,
  FieldHint,
  FieldLabel,
  InputTextarea,
  InputTextareaCount,
} from "../../../src";
import type { Values } from "../../controls";

export const about = "A text of several lines, in a box that grows while it's typed.";

export const controls = {
  placeholder: "Say something about you",
  disabled: false,
  readOnly: false,
} as const;

export function Sandbox({ placeholder, disabled, readOnly }: Values<typeof controls>) {
  return (
    <InputTextarea
      aria-label="Sandbox"
      placeholder={placeholder}
      disabled={disabled}
      readOnly={readOnly}
    />
  );
}

export function CharactersLeft() {
  const [text, setText] = useState("I play on a tablet, mostly IN charts.");
  return (
    <Field>
      <FieldLabel>Introduction</FieldLabel>
      <InputTextarea
        value={text}
        onChange={(event) => setText(event.currentTarget.value)}
        maxLength={200}
      />
      <InputTextareaCount>{`${200 - text.length} characters left`}</InputTextareaCount>
      <FieldHint>Shown on your profile</FieldHint>
    </Field>
  );
}

export function TooLong() {
  const [text, setText] = useState("The second drop is hard to read with this speed.");
  const left = 40 - text.length;
  return (
    <div className="grid gap-1">
      <InputTextarea
        aria-label="Comment"
        value={text}
        onChange={(event) => setText(event.currentTarget.value)}
        aria-invalid={left < 0}
      />
      <InputTextareaCount className={left < 0 ? "text-red" : ""}>
        {left < 0 ? `${-left} characters too many` : `${left} characters left`}
      </InputTextareaCount>
    </div>
  );
}

export function SentWithAForm() {
  const [sent, setSent] = useState("");
  return (
    <form
      action={(form) => setSent(String(form.get("reason")))}
      className="grid justify-items-start gap-4"
    >
      <Field className="w-full sm:grid-cols-1 sm:*:not-first:col-start-1">
        <FieldLabel>Why should this replay be looked at?</FieldLabel>
        <InputTextarea name="reason" required />
      </Field>
      <Button type="submit">Report</Button>
      <p role="status" className="whitespace-pre-wrap">
        {sent}
      </p>
    </form>
  );
}

export function Sizes() {
  return (
    <div className="grid gap-4">
      <InputTextarea
        aria-label="Message"
        placeholder="Message to the room"
        className="max-h-24 min-h-10"
      />
      <InputTextarea
        aria-label="Release notes"
        defaultValue={"Adds a practice mode\nFixes the speed of fan charts"}
        className="min-h-40 text-lg"
      />
    </div>
  );
}
