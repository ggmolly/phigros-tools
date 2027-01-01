import { useState } from "react";
import { FieldLabel, Setting, Settings, Slider, SliderFill, SliderThumb } from "../../src";

export default function SettingSlider() {
  const [size, setSize] = useState(1);
  return (
    <Settings>
      <Setting>
        <FieldLabel className="basis-full">Size: {size.toFixed(2)}</FieldLabel>
        <Slider min={0.5} max={2} step={0.01}>
          <SliderFill to={size} />
          <SliderThumb value={size} onValueChange={setSize} />
        </Slider>
      </Setting>
    </Settings>
  );
}
