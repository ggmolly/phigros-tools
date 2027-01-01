import { useState } from "react";
import {
  Bar,
  Cross,
  Field,
  FieldHint,
  FieldLabel,
  Input,
  Segment,
  Segments,
  Slider,
  SliderFill,
  SliderThumb,
  Swatch,
  Switch,
} from "../../src";

const MODES = ["Loop", "Once"] as const;

export function NameAndSpeed() {
  const [speed, setSpeed] = useState(1);
  return (
    <>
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
          <output className="min-w-12 text-end">{speed.toFixed(2)}x</output>
        </div>
      </Field>
    </>
  );
}

export default function Fields() {
  const [mode, setMode] = useState<(typeof MODES)[number]>("Loop");
  return (
    <div className="grid gap-5">
      <NameAndSpeed />
      <Field>
        <FieldLabel>Count in</FieldLabel>
        <Switch defaultChecked />
        <FieldHint>Four beats before the song</FieldHint>
      </Field>
      <Field>
        <FieldLabel>Mode</FieldLabel>
        <Segments>
          {MODES.map((each) => (
            <Segment key={each} checked={each === mode} onChange={() => setMode(each)}>
              {each}
            </Segment>
          ))}
        </Segments>
      </Field>
      <Field>
        <FieldLabel>Color</FieldLabel>
        <Bar className="min-h-10 ps-0 pe-3">
          <button
            type="button"
            className="flex flex-1 cursor-pointer items-center gap-4 hover:text-glow focus-visible:outline-2 focus-visible:outline-glow"
          >
            <Swatch color="#ffd14d" className="h-10" />
            #FFD14D
          </button>
          <button
            type="button"
            aria-label="No color"
            className="cursor-pointer p-1 text-dim hover:text-glow focus-visible:outline-2 focus-visible:outline-glow"
          >
            <Cross className="size-4" />
          </button>
        </Bar>
      </Field>
    </div>
  );
}
