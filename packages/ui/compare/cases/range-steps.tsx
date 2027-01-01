import { useState } from "react";
import { Minus, Plus, Slider, SliderFill, SliderThumb, StepButton } from "../../src";

const MIN = 1;
const MAX = 18;

export default function RangeSteps() {
  const [from, setFrom] = useState(6);
  const [to, setTo] = useState(13);
  return (
    <div className="grid gap-3">
      <div className="flex justify-between px-1">
        {[
          { name: "From", value: from, set: setFrom, low: MIN, high: to },
          { name: "To", value: to, set: setTo, low: from, high: MAX },
        ].map(({ name, value, set, low, high }) => (
          <div key={name} className="flex items-center gap-3">
            <StepButton
              aria-label={`${name}, less`}
              disabled={value === low}
              onClick={() => set(value - 1)}
            >
              <Minus />
            </StepButton>
            <output className="min-w-6 text-center text-xl">{value}</output>
            <StepButton
              aria-label={`${name}, more`}
              disabled={value === high}
              onClick={() => set(value + 1)}
            >
              <Plus />
            </StepButton>
          </div>
        ))}
      </div>
      <Slider min={MIN} max={MAX}>
        <SliderFill from={from} to={to} />
        <SliderThumb
          value={from}
          onValueChange={(next) => setFrom(Math.min(next, to))}
          aria-label="From"
        />
        <SliderThumb
          value={to}
          onValueChange={(next) => setTo(Math.max(next, from))}
          aria-label="To"
        />
      </Slider>
    </div>
  );
}
