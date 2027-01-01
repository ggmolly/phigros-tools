import { useEffect, useState } from "react";
import {
  Button,
  Timeline,
  TimelineCurve,
  TimelineLine,
  TimelineMark,
  TimelineThumb,
} from "../../../src";
import type { Values } from "../../controls";
import { clock } from "../../data";

export const about = "The time of a song to move in, or two moments of it to pick.";

export const controls = {
  length: { min: 30, max: 300, step: 10, value: 150 },
  curve: true,
} as const;

export function Sandbox({ length, curve }: Values<typeof controls>) {
  const [at, setAt] = useState(42);
  const now = Math.min(at, length);
  return (
    <div className="flex items-center gap-2">
      <span className="text-dim tabular-nums">{clock(now)}</span>
      <Timeline length={length}>
        {curve ? (
          <TimelineCurve values={[4, 6, 4.5, 9, 7, 3]} played={now / length} />
        ) : (
          <TimelineLine from={0} to={now} />
        )}
        <TimelineThumb
          aria-label="Position"
          aria-valuetext={clock(now)}
          value={now}
          onValueChange={setAt}
        />
      </Timeline>
      <span className="text-dim tabular-nums">{clock(length)}</span>
    </div>
  );
}

export function PartOfASong() {
  const [start, setStart] = useState(20);
  const [end, setEnd] = useState(60);
  return (
    <div className="flex items-center gap-2 py-6">
      <span className="text-dim">{clock(0)}</span>
      <Timeline length={154} step={1}>
        <TimelineLine from={start} to={end} />
        <TimelineMark from={90} to={120}>
          Chorus
        </TimelineMark>
        <TimelineThumb
          aria-label="Start"
          aria-valuetext={clock(start)}
          value={start}
          onValueChange={(next) => setStart(Math.min(next, end - 1))}
        >
          {clock(start)}
        </TimelineThumb>
        <TimelineThumb
          aria-label="End"
          aria-valuetext={clock(end)}
          value={end}
          onValueChange={(next) => setEnd(Math.max(next, start + 1))}
        >
          {clock(end)}
        </TimelineThumb>
      </Timeline>
      <span className="text-dim">{clock(154)}</span>
    </div>
  );
}

export function Playing() {
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setAt((before) => (before + 0.1) % 30), 100);
    return () => clearInterval(timer);
  }, [playing]);
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button onClick={() => setPlaying(!playing)} className="min-w-24">
        {playing ? "Pause" : "Play"}
      </Button>
      <Timeline length={30}>
        <TimelineCurve values={[1, 3, 2, 5, 8, 6, 9, 4, 2]} played={at / 30} />
        <TimelineThumb
          aria-label="Position"
          aria-valuetext={clock(at)}
          value={at}
          onValueChange={setAt}
        />
      </Timeline>
      <span className="text-dim tabular-nums">{clock(at)}</span>
    </div>
  );
}
