import { useState } from "react";
import { Checkbox } from "../../src";

export default function CheckboxCase() {
  const [shown, setShown] = useState(true);
  return (
    <Checkbox checked={shown} onChange={(event) => setShown(event.currentTarget.checked)}>
      Spectators
    </Checkbox>
  );
}
