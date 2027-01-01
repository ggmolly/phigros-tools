import { useState } from "react";
import { Button, Field, FieldHint, FieldLabel, InputNumber } from "../../../src";
import type { Values } from "../../controls";

export const about =
  "A number to type or to step with the arrow keys, written with its unit in the reader's language.";

export const controls = {
  style: ["decimal", "percent"],
  locale: ["en", "fr", "ar-EG"],
  step: { min: 0.05, max: 1, step: 0.05, value: 0.05 },
  buttons: true,
  disabled: false,
} as const;

export function Sandbox({ style, locale, step, buttons, disabled }: Values<typeof controls>) {
  const [value, setValue] = useState<number | undefined>(0.5);
  return (
    <InputNumber
      aria-label="Sandbox"
      value={value}
      onValueChange={setValue}
      min={0}
      max={10}
      step={step}
      locale={locale}
      format={{ style }}
      minusLabel={buttons ? "Less" : undefined}
      plusLabel={buttons ? "More" : undefined}
      disabled={disabled}
    />
  );
}

export function WithAUnit() {
  const [offset, setOffset] = useState<number | undefined>(-15);
  return (
    <Field>
      <FieldLabel>Chart offset</FieldLabel>
      <InputNumber
        value={offset}
        onValueChange={setOffset}
        min={-400}
        max={600}
        step={5}
        locale="en"
        format={{ style: "unit", unit: "millisecond" }}
        minusLabel="Sooner"
        plusLabel="Later"
      />
      <FieldHint>From −400 to 600 ms, by 5 ms</FieldHint>
    </Field>
  );
}

export function WithDecimals() {
  const [speed, setSpeed] = useState<number | undefined>(1);
  return (
    <Field>
      <FieldLabel>Note speed</FieldLabel>
      <InputNumber
        value={speed}
        onValueChange={setSpeed}
        min={0.1}
        max={3}
        step={0.1}
        locale="fr"
        format={{ minimumFractionDigits: 1 }}
        minusLabel="Slower"
        plusLabel="Faster"
      />
    </Field>
  );
}

export function WithoutButtons() {
  const [score, setScore] = useState<number | undefined>();
  return (
    <div className="flex flex-wrap items-center gap-4">
      <InputNumber
        aria-label="Lowest score"
        placeholder="Any score"
        value={score}
        onValueChange={setScore}
        min={0}
        max={1000000}
        step={1000}
        locale="en"
        className="w-40 text-start"
      />
      <span role="status">
        {score === undefined ? "Every replay" : `Replays from ${score.toLocaleString("en")} points`}
      </span>
    </div>
  );
}

export function SentWithAForm() {
  const [players, setPlayers] = useState<number | undefined>(4);
  const [sent, setSent] = useState("");
  return (
    <form
      action={(form) => setSent(`Opened for ${form.get("players")} players`)}
      className="grid justify-items-start gap-4"
    >
      <Field className="w-full">
        <FieldLabel>Players in the room</FieldLabel>
        <InputNumber
          name="players"
          value={players}
          onValueChange={setPlayers}
          min={2}
          max={16}
          locale="en"
          minusLabel="Fewer"
          plusLabel="More"
          required
          className="w-48"
        />
      </Field>
      <Button type="submit">Open the room</Button>
      <p role="status">{sent}</p>
    </form>
  );
}
