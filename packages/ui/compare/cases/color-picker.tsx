import { useState } from "react";
import {
  type Color,
  ColorAlpha,
  ColorArea,
  ColorCode,
  ColorHue,
  ColorPicker,
  ColorSwatches,
  Swatch,
} from "../../src";

export const COLORS = [
  { color: "#ffffff", name: "White" },
  { color: "#61616f", name: "Gray" },
  { color: "#05212b", name: "Dark" },
  { color: "#e2696d", name: "Pink" },
  { color: "#c43a33", name: "Red" },
  { color: "#ffd14d", name: "Gold" },
  { color: "#ffeca0", name: "Cream" },
  { color: "#99eb8c", name: "Light green" },
  { color: "#4aa84a", name: "Green" },
  { color: "#a2eeff", name: "Light blue" },
  { color: "#3a78c0", name: "Blue" },
  { color: "#8c66ff", name: "Purple" },
] as const satisfies { color: Color; name: string }[];

export default function ColorPickerCase() {
  const [color, setColor] = useState<Color>("#ffd14d");
  return (
    <ColorPicker value={color} onValueChange={setColor} className="px-6">
      <div className="flex gap-4">
        <ColorArea
          saturationLabel="Saturation"
          brightnessLabel="Brightness"
          className="h-32 flex-1"
        />
        <div className="grid w-28 content-start gap-2">
          <div className="flex">
            <Swatch color="#ffd14d" className="h-24 w-1/3" />
            <Swatch color={color} className="h-24 w-2/3" />
          </div>
          <ColorCode aria-label="Color code" />
        </div>
      </div>
      <ColorHue aria-label="Hue" />
      <ColorAlpha aria-label="Opacity" />
      <ColorSwatches aria-label="Colors" colors={COLORS} />
    </ColorPicker>
  );
}
