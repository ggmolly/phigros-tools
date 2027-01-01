import {
  Field,
  FieldLabel,
  Input,
  Segment,
  Segments,
  Slider,
  SliderFill,
  SliderThumb,
  Switch,
} from "../src";

type Scale = { min: number; max: number; step?: number; value: number };

/** What a sandbox lets change: a text, something on or off, one of a few words, a number. */
export type Controls = Record<string, string | boolean | readonly string[] | Scale>;

/** What the sandbox is given for its controls. */
export type Values<C extends Controls> = {
  -readonly [Name in keyof C]: C[Name] extends readonly (infer Word)[]
    ? Word
    : C[Name] extends Scale
      ? number
      : C[Name] extends boolean
        ? boolean
        : string;
};

export type Value = string | boolean | number;

const isWords = (control: Controls[string]): control is readonly string[] => Array.isArray(control);

export const startOf = (controls: Controls): Record<string, Value> =>
  Object.fromEntries(
    Object.entries(controls).map(([name, control]) => {
      if (isWords(control)) return [name, control[0] ?? ""];
      return [name, typeof control === "object" ? control.value : control];
    }),
  );

function ControlInput({
  control,
  value,
  onChange,
}: {
  control: Controls[string];
  value?: Value;
  onChange: (value: Value) => void;
}) {
  if (isWords(control))
    return (
      <Segments>
        {control.map((word) => (
          <Segment key={word} checked={word === value} onChange={() => onChange(word)}>
            {word}
          </Segment>
        ))}
      </Segments>
    );
  if (typeof control === "object")
    return (
      <div className="flex items-center gap-3">
        <Slider min={control.min} max={control.max} step={control.step}>
          <SliderFill to={Number(value)} />
          <SliderThumb value={Number(value)} onValueChange={onChange} />
        </Slider>
        <output className="min-w-10 text-end tabular-nums">{value}</output>
      </div>
    );
  if (typeof control === "boolean")
    return (
      <Switch
        checked={value === true}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
    );
  return <Input value={String(value)} onChange={(event) => onChange(event.currentTarget.value)} />;
}

export function ControlList({
  controls,
  values,
  onChange,
}: {
  controls: Controls;
  values: Record<string, Value>;
  onChange: (name: string, value: Value) => void;
}) {
  return (
    <div className="grid content-start gap-4">
      {Object.entries(controls).map(([name, control]) => (
        <Field key={name} className="sm:grid-cols-1 sm:*:not-first:col-start-1">
          <FieldLabel className="text-base text-dim">{name}</FieldLabel>
          <ControlInput
            control={control}
            value={values[name]}
            onChange={(value) => onChange(name, value)}
          />
        </Field>
      ))}
    </div>
  );
}
