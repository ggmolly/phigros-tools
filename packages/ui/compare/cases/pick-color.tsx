import { useState } from "react";
import {
  Button,
  type Color,
  ColorArea,
  ColorCode,
  ColorHue,
  ColorPicker,
  ColorSwatches,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogTitle,
  Swatch,
} from "../../src";
import { COLORS } from "./color-picker";

export default function PickColor() {
  const [color, setColor] = useState<Color>("#ffd14d");
  return (
    <Dialog open>
      <DialogHead>
        <DialogTitle>Color of the line</DialogTitle>
        <DialogClose aria-label="Close" />
      </DialogHead>
      <ColorPicker value={color} onValueChange={setColor} className="px-5">
        <div className="flex gap-4">
          <ColorArea saturationLabel="Saturation" brightnessLabel="Brightness" className="flex-1" />
          <div className="grid w-28 content-start gap-2">
            <div className="flex">
              <Swatch color="#ffd14d" className="h-32 w-1/3" />
              <Swatch color={color} className="h-32 w-2/3" />
            </div>
            <ColorCode aria-label="Color code" />
          </div>
        </div>
        <ColorHue aria-label="Hue" />
        <ColorSwatches aria-label="Colors" colors={COLORS} />
        <Button look="glass" className="justify-self-start">
          The game's own
        </Button>
      </ColorPicker>
      <DialogActions>
        <Button look="glass">Cancel</Button>
        <Button>OK</Button>
      </DialogActions>
    </Dialog>
  );
}
