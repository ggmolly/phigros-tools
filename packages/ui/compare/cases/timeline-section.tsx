import { useState } from "react";
import { Timeline, TimelineLine, TimelineMark, TimelineThumb } from "../../src";
import { clock } from "../songs";

const LENGTH = 154;

export default function TimelineSection() {
  const [start, setStart] = useState(20);
  const [end, setEnd] = useState(60);
  return (
    <div className="flex items-center gap-2 pt-6">
      <span className="text-dim">{clock(0)}</span>
      <Timeline length={LENGTH} step={1}>
        <TimelineLine from={start} to={end} />
        <TimelineMark from={90} to={120}>
          Chorus
        </TimelineMark>
        <TimelineThumb
          value={start}
          onValueChange={(next) => setStart(Math.min(next, end - 1))}
          aria-label="Start"
          aria-valuetext={clock(start)}
        >
          {clock(start)} Start
        </TimelineThumb>
        <TimelineThumb
          value={end}
          onValueChange={(next) => setEnd(Math.max(next, start + 1))}
          aria-label="End"
          aria-valuetext={clock(end)}
        >
          {clock(end)} End
        </TimelineThumb>
      </Timeline>
      <span className="text-dim">{clock(LENGTH)}</span>
    </div>
  );
}
