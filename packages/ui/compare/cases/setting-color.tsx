import { ArrowPlate, ArrowRight, SettingButton, Settings, Swatch } from "../../src";

export default function SettingColor() {
  return (
    <Settings>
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
