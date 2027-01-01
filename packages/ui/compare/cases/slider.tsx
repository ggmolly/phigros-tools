import { useState } from "react";
import { Slider, SliderFill, SliderThumb } from "../../src";

export default function SliderCase() {
  const [value, setValue] = useState(5);
  return (
    <Slider max={10}>
      <SliderFill to={value} />
      <SliderThumb value={value} onValueChange={setValue} aria-label="Slider" />
    </Slider>
  );
}
