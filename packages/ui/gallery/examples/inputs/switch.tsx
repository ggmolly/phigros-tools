import { useState } from "react";
import { Field, FieldLabel, Input, Setting, Switch } from "../../../src";
import type { Values } from "../../controls";

export const about = "On or off, changed at once.";

export const controls = { disabled: false } as const;

export function Sandbox({ disabled }: Values<typeof controls>) {
  return (
    <Switch
      aria-label="Sandbox"
      defaultChecked
      disabled={disabled}
      className="justify-self-center"
    />
  );
}

export function BesideItsLabel() {
  const [on, setOn] = useState(true);
  return (
    <Setting className="justify-between">
      <FieldLabel>Online status</FieldLabel>
      <Switch checked={on} onChange={(event) => setOn(event.currentTarget.checked)} />
    </Setting>
  );
}

export function ShowingMore() {
  const [on, setOn] = useState(false);
  return (
    <div className="grid gap-5">
      <Field>
        <FieldLabel>Password</FieldLabel>
        <Switch checked={on} onChange={(event) => setOn(event.currentTarget.checked)} />
      </Field>
      {on && (
        <Field>
          <FieldLabel>Its text</FieldLabel>
          <Input type="password" />
        </Field>
      )}
    </div>
  );
}
