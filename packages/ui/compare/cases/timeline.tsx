import { useState } from "react";
import { Timeline, TimelineCurve, TimelineThumb } from "../../src";
import { clock } from "../songs";

const LENGTH = 154;
const NOTES = [4, 6, 4.5, 9, 7, 3];

export default function TimelineCase() {
  const [at, setAt] = useState(42);
  return (
    <div className="flex items-center gap-2">
      <span className="text-dim">{clock(at)}</span>
      <Timeline length={LENGTH}>
        <TimelineCurve values={NOTES} played={at / LENGTH} />
        <TimelineThumb
          value={at}
          onValueChange={setAt}
          aria-label="Position"
          aria-valuetext={clock(at)}
        />
      </Timeline>
      <span className="text-dim">{clock(LENGTH)}</span>
    </div>
  );
}
