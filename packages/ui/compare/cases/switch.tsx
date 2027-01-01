import { useState } from "react";
import { ToggleButton } from "../../src";

export default function SwitchCase() {
  const [mirror, setMirror] = useState(false);
  const [practice, setPractice] = useState(true);
  return (
    <div className="flex gap-2 ps-12 pt-14">
      <ToggleButton pressed={mirror} onClick={() => setMirror(!mirror)}>
        Mirror
      </ToggleButton>
      <ToggleButton pressed={practice} onClick={() => setPractice(!practice)}>
        Practice
      </ToggleButton>
    </div>
  );
}
