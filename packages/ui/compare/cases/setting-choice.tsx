import { FieldHint, FieldLabel, Select, Setting, Settings } from "../../src";

export default function SettingChoice() {
  return (
    <Settings>
      <Setting>
        <FieldLabel className="flex-1">Style</FieldLabel>
        <Select>
          <option>osu</option>
          <option>classic</option>
        </Select>
        <FieldHint className="basis-full">How the bar looks</FieldHint>
      </Setting>
    </Settings>
  );
}
