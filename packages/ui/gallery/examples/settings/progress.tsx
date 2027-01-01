import { useEffect, useState } from "react";
import { Progress } from "../../../src";
import type { Values } from "../../controls";

export const about = "How far something went, its text black where the white reached it.";

export const controls = {
  value: { min: 0, max: 100, value: 40 },
  text: "Downloading",
} as const;

export function Sandbox({ value, text }: Values<typeof controls>) {
  return (
    <Progress aria-label={text} value={value} max={100}>
      {text}, {value}%
    </Progress>
  );
}

export function GoingOn() {
  const [done, setDone] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setDone((before) => (before + 1) % 41), 100);
    return () => clearInterval(timer);
  }, []);
  return (
    <Progress aria-label="song.zip" value={done} max={40}>
      <span>song.zip</span>
      <span>{done} / 40 MB</span>
    </Progress>
  );
}

export function SeveralOfThem() {
  return (
    <div className="grid gap-3">
      {[0.2, 0.55, 0.9].map((value) => (
        <Progress key={value} aria-label="Chapter" value={value}>
          <span>Chapter</span>
          <span>{Math.round(value * 100)}%</span>
        </Progress>
      ))}
    </div>
  );
}
