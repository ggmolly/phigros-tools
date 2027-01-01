import { useState } from "react";
import {
  FieldLabel,
  Minus,
  Plus,
  Setting,
  Slider,
  SliderFill,
  SliderThumb,
  StepButton,
} from "../../src";

export default function SliderSteps() {
  const [value, setValue] = useState(5);
  return (
    <Setting>
      <FieldLabel className="flex-1">Slider</FieldLabel>
      <output className="text-dim">{value}</output>
      <div className="flex basis-full gap-2 px-1">
        <StepButton aria-label="Less" disabled={value === 0} onClick={() => setValue(value - 1)}>
          <Minus />
        </StepButton>
        <Slider max={10}>
          <SliderFill to={value} />
          <SliderThumb value={value} onValueChange={setValue} />
        </Slider>
        <StepButton aria-label="More" disabled={value === 10} onClick={() => setValue(value + 1)}>
          <Plus />
        </StepButton>
      </div>
    </Setting>
  );
}
