import { useState } from "react";
import { Tab, Tabs } from "../../src";

const TABS = ["Rooms", "Friends", "Tournaments"] as const;

export default function Titles() {
  const [shown, setShown] = useState<(typeof TABS)[number]>("Rooms");
  return (
    <Tabs aria-label="Play">
      {TABS.map((name) => (
        <Tab key={name} aria-current={name === shown} onClick={() => setShown(name)}>
          {name}
        </Tab>
      ))}
    </Tabs>
  );
}
