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
} from "../../../src";
import type { Values } from "../../controls";
import { COLORS } from "../../data";

export const about = "A color to pick. Keep only the parts that are needed.";

export const controls = { opacity: true, swatches: true, code: true } as const;

export function Sandbox({ opacity, swatches, code }: Values<typeof controls>) {
  const [color, setColor] = useState<Color>("#ffd14d");
  return (
    <ColorPicker value={color} onValueChange={setColor} className="px-6">
      <div className="flex gap-4">
        <ColorArea saturationLabel="Saturation" brightnessLabel="Brightness" className="flex-1" />
        <div className="grid w-24 content-start gap-2">
          <Swatch color={color} className="h-32 w-full" />
          {code && <ColorCode aria-label="Color code" />}
        </div>
      </div>
      <ColorHue aria-label="Hue" />
      {opacity && <ColorAlpha aria-label="Opacity" />}
      {swatches && <ColorSwatches aria-label="Colors" colors={COLORS} />}
    </ColorPicker>
  );
}

export function OnlyAFewColors() {
  const [color, setColor] = useState<Color>("#c43a33");
  return (
    <ColorPicker value={color} onValueChange={setColor}>
      <ColorSwatches aria-label="Colors" colors={COLORS} />
    </ColorPicker>
  );
}

export function OnlyAHue() {
  const [color, setColor] = useState<Color>("#3a78c0");
  return (
    <ColorPicker
      value={color}
      onValueChange={setColor}
      className="grid-cols-[auto_1fr] items-center gap-5"
    >
      <Swatch color={color} />
      <ColorHue aria-label="Hue" />
    </ColorPicker>
  );
}

export function Swatches() {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Swatch color="#ffd14d" />
      <Swatch color="#3a78c080" />
      <Swatch color="#c43a33" className="size-12" />
      <Swatch color="#99eb8c" className="h-4 w-40" />
    </div>
  );
}
