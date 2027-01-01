import { useState } from "react";
import {
  ArrowPlate,
  ArrowRight,
  Eye,
  FieldHint,
  FieldLabel,
  Header,
  HeaderIcon,
  HeaderLine,
  HeaderNote,
  HeaderTitle,
  Select,
  Setting,
  SettingButton,
  SettingLink,
  Settings,
  Slider,
  SliderFill,
  SliderThumb,
  Swatch,
  Switch,
} from "../../../src";
import type { Values } from "../../controls";

export const about = "The panel of the game's settings, each of its rows a step along the slant.";

export const controls = { label: "Big notes", hint: "Twice the size" } as const;

export function Sandbox({ label, hint }: Values<typeof controls>) {
  return (
    <Settings>
      <Setting>
        <FieldLabel className="flex-1">{label}</FieldLabel>
        <Switch defaultChecked />
        <FieldHint className="w-full">{hint}</FieldHint>
      </Setting>
      <Setting>
        <FieldLabel className="flex-1">Louder hits</FieldLabel>
        <Switch />
      </Setting>
    </Settings>
  );
}

export function APage() {
  const [size, setSize] = useState(1);
  return (
    <Settings>
      <Header>
        <HeaderIcon>
          <Eye />
        </HeaderIcon>
        <HeaderTitle>Look</HeaderTitle>
        <HeaderLine />
        <HeaderNote>Of the notes</HeaderNote>
      </Header>
      <Setting className="grid">
        <FieldLabel>Size: {size.toFixed(2)}</FieldLabel>
        <Slider min={0.5} max={2} step={0.05}>
          <SliderFill to={size} />
          <SliderThumb value={size} onValueChange={setSize} />
        </Slider>
      </Setting>
      <Setting>
        <FieldLabel className="flex-1">Style</FieldLabel>
        <Select>
          <option>osu</option>
          <option>etterna</option>
        </Select>
      </Setting>
      <SettingButton>
        <span>Trail color</span>
        <Swatch color="#ffd14d" />
        <ArrowPlate>
          <ArrowRight className="size-5" />
        </ArrowPlate>
      </SettingButton>
    </Settings>
  );
}

export function RowsThatOpenSomething() {
  return (
    <Settings>
      <SettingButton>
        <span>Calibrate</span>
        <ArrowPlate>
          <ArrowRight className="size-5" />
        </ArrowPlate>
      </SettingButton>
      <SettingLink href="https://docs.phigros.tools" target="_blank" rel="noreferrer">
        <span>Open the docs</span>
        <ArrowPlate>
          <ArrowRight className="size-5" />
        </ArrowPlate>
      </SettingLink>
    </Settings>
  );
}
