import { useState } from "react";
import {
  Button,
  Field,
  FieldError,
  FieldHint,
  FieldLabel,
  Input,
  Segment,
  Segments,
  Slider,
  SliderFill,
  SliderThumb,
  Switch,
} from "../../../src";
import type { Values } from "../../controls";

export const about =
  "A control of a form beside its label, its hint and its error, which a screen reader reads together.";

export const controls = {
  label: "Count in",
  hint: "Four beats before the song",
  error: "",
} as const;

export function Sandbox({ label, hint, error }: Values<typeof controls>) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <Switch defaultChecked />
      <FieldHint>{hint}</FieldHint>
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}

export function OfEachKind() {
  const [speed, setSpeed] = useState(1);
  const [mode, setMode] = useState("Loop");
  return (
    <div className="grid gap-5">
      <Field>
        <FieldLabel>Name</FieldLabel>
        <Input placeholder="Warmup" />
      </Field>
      <Field>
        <FieldLabel>Speed</FieldLabel>
        <div className="flex items-center gap-4">
          <Slider min={0.5} max={2} step={0.05}>
            <SliderFill to={speed} />
            <SliderThumb value={speed} onValueChange={setSpeed} />
          </Slider>
          <output className="min-w-12 text-end tabular-nums">{speed.toFixed(2)}x</output>
        </div>
      </Field>
      <Field>
        <FieldLabel>Mode</FieldLabel>
        <Segments>
          {["Loop", "Once"].map((each) => (
            <Segment key={each} checked={each === mode} onChange={() => setMode(each)}>
              {each}
            </Segment>
          ))}
        </Segments>
      </Field>
      <Field>
        <FieldLabel>Count in</FieldLabel>
        <Switch defaultChecked />
        <FieldHint>Four beats before the song</FieldHint>
      </Field>
    </div>
  );
}

export function UnderItsLabel() {
  return (
    <Field className="sm:grid-cols-1 sm:*:not-first:col-start-1">
      <FieldLabel>Introduction</FieldLabel>
      <Input placeholder="Say something about you" />
      <FieldHint>Shown on your profile</FieldHint>
    </Field>
  );
}

export function WithAnError() {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const input = event.currentTarget.querySelector("input");
        setError(name.trim() ? "" : "The room needs a name");
        if (!name.trim()) input?.focus();
      }}
      className="grid justify-items-start gap-4"
    >
      <Field className="w-full">
        <FieldLabel>Room name</FieldLabel>
        <Input required value={name} onChange={(event) => setName(event.currentTarget.value)} />
        <FieldHint>Shown in the list of rooms</FieldHint>
        {error && <FieldError>{error}</FieldError>}
      </Field>
      <Button type="submit">Open the room</Button>
    </form>
  );
}
