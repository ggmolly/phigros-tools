import { Backdrop, Hud } from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about = "Words over a play that leave its middle free.";

export const controls = { start: "Practice 1.25x", end: "3 misses" } as const;

export function Sandbox({ start, end }: Values<typeof controls>) {
  return (
    <div className="relative isolate h-40 pt-4">
      <Backdrop src={SONGS[0]?.cover} />
      <Hud>
        <span className="text-gold">{start}</span>
        <span className="text-red">{end}</span>
      </Hud>
    </div>
  );
}

export function InTheCorners() {
  return (
    <div className="relative isolate grid h-44 content-between py-4">
      <Backdrop src={SONGS[2]?.cover} />
      <Hud>
        <span>Combo 128</span>
        <span className="tabular-nums">0987654</span>
      </Hud>
      <Hud className="text-dim">
        <span>Igallta</span>
        <span>IN 15.7</span>
      </Hud>
    </div>
  );
}
