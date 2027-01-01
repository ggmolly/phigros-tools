import { useState } from "react";
import { Minus, Plus, Slider, SliderFill, SliderThumb, StepButton } from "../../../src";
import type { Values } from "../../controls";

export const about = "A number to slide to, or two for a range. Each thumb takes the arrow keys.";

export const controls = {
  min: { min: 0, max: 50, value: 0 },
  max: { min: 60, max: 200, value: 100 },
  step: { min: 1, max: 25, value: 1 },
} as const;

export function Sandbox({ min, max, step }: Values<typeof controls>) {
  const [value, setValue] = useState(60);
  return (
    <div className="flex items-center gap-4">
      <Slider min={min} max={max} step={step}>
        <SliderFill to={value} />
        <SliderThumb aria-label="Sandbox" value={value} onValueChange={setValue} />
      </Slider>
      <output className="min-w-10 text-end tabular-nums">{value}</output>
    </div>
  );
}

export function ARange() {
  const [from, setFrom] = useState(6);
  const [to, setTo] = useState(13);
  return (
    <div className="flex items-center gap-4">
      <output className="min-w-6 tabular-nums">{from}</output>
      <Slider min={1} max={18}>
        <SliderFill from={from} to={to} />
        <SliderThumb
          aria-label="From"
          value={from}
          onValueChange={(next) => setFrom(Math.min(next, to))}
        />
        <SliderThumb
          aria-label="To"
          value={to}
          onValueChange={(next) => setTo(Math.max(next, from))}
        />
      </Slider>
      <output className="min-w-6 text-end tabular-nums">{to}</output>
    </div>
  );
}

export function WithSteps() {
  const [speed, setSpeed] = useState(100);
  return (
    <div className="flex flex-wrap items-center gap-2 sm:gap-4">
      <StepButton aria-label="Slower" disabled={speed === 50} onClick={() => setSpeed(speed - 5)}>
        <Minus />
      </StepButton>
      <Slider min={50} max={200} step={5} className="min-w-20">
        <SliderFill to={speed} />
        <SliderThumb
          aria-label="Speed"
          aria-valuetext={`${speed}%`}
          value={speed}
          onValueChange={setSpeed}
        />
      </Slider>
      <StepButton aria-label="Faster" disabled={speed === 200} onClick={() => setSpeed(speed + 5)}>
        <Plus />
      </StepButton>
      <output className="ms-auto min-w-12 text-end tabular-nums">{speed}%</output>
    </div>
  );
}

export function FromTheMiddle() {
  const [offset, setOffset] = useState(40);
  return (
    <div className="flex items-center gap-4">
      <Slider min={-200} max={200} step={5}>
        <SliderFill from={Math.min(0, offset)} to={Math.max(0, offset)} className="bg-gold" />
        <SliderThumb aria-label="Offset" value={offset} onValueChange={setOffset} />
      </Slider>
      <output className="min-w-16 text-end tabular-nums">{offset} ms</output>
    </div>
  );
}
