import { useState } from "react";
import { FieldHint, FieldLabel, Setting, Settings, Switch } from "../../src";

export default function SettingToggle() {
  const [big, setBig] = useState(true);
  const [loud, setLoud] = useState(false);
  return (
    <Settings>
      <Setting>
        <FieldLabel className="flex-1">Big notes</FieldLabel>
        <Switch checked={big} onChange={(event) => setBig(event.currentTarget.checked)} />
        <FieldHint className="basis-full">Twice the size</FieldHint>
      </Setting>
      <Setting>
        <FieldLabel className="flex-1">Louder hits</FieldLabel>
        <Switch checked={loud} onChange={(event) => setLoud(event.currentTarget.checked)} />
      </Setting>
    </Settings>
  );
}
