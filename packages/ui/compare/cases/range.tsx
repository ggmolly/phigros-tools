import { useState } from "react";
import { Slider, SliderFill, SliderThumb } from "../../src";

export default function RangeCase() {
  const [[from, to], setRange] = useState<[number, number]>([6, 13]);
  return (
    <Slider min={1} max={18}>
      <SliderFill from={from} to={to} />
      <SliderThumb
        value={from}
        onValueChange={(next) => setRange([Math.min(next, to), to])}
        aria-label="From"
      />
      <SliderThumb
        value={to}
        onValueChange={(next) => setRange([from, Math.max(next, from)])}
        aria-label="To"
      />
    </Slider>
  );
}
