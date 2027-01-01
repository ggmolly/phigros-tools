import { useState } from "react";
import { Tab, Tabs } from "../../src";

const TABS = ["Gameplay", "Profile", "Misc.", "Phigros++", "My mod"] as const;

export default function SettingTab() {
  const [shown, setShown] = useState<(typeof TABS)[number]>("My mod");
  return (
    <Tabs aria-label="Settings">
      {TABS.map((name) => (
        <Tab key={name} aria-current={name === shown} onClick={() => setShown(name)}>
          {name}
        </Tab>
      ))}
    </Tabs>
  );
}
