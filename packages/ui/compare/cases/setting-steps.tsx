import { useState } from "react";
import {
  FieldHint,
  FieldLabel,
  Minus,
  Plus,
  Setting,
  Settings,
  Slider,
  SliderFill,
  SliderThumb,
  StepButton,
} from "../../src";

export default function SettingSteps() {
  const [offset, setOffset] = useState(0);
  return (
    <Settings>
      <Setting>
        <FieldLabel className="flex-1">Offset</FieldLabel>
        <output className="text-dim">{offset}ms</output>
        <div className="flex basis-full gap-2">
          <StepButton
            aria-label="Earlier"
            disabled={offset === -100}
            onClick={() => setOffset(offset - 5)}
          >
            <Minus />
          </StepButton>
          <Slider min={-100} max={100} step={5}>
            <SliderFill to={offset} />
            <SliderThumb
              value={offset}
              onValueChange={setOffset}
              aria-valuetext={`${offset} milliseconds`}
            />
          </Slider>
          <StepButton
            aria-label="Later"
            disabled={offset === 100}
            onClick={() => setOffset(offset + 5)}
          >
            <Plus />
          </StepButton>
        </div>
        <FieldHint className="ms-auto">*Shown under it</FieldHint>
      </Setting>
    </Settings>
  );
}
