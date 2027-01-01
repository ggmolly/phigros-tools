import { useState } from "react";
import { Button, SideButton, Sparks, Star } from "../../../src";
import type { Values } from "../../controls";

export const about = "Sparks flying out of the middle of its box, for a win or a new best.";

export const controls = {
  count: { min: 4, max: 40, value: 16 },
  reach: { min: 30, max: 200, step: 10, value: 110 },
} as const;

export function Sandbox({ count, reach }: Values<typeof controls>) {
  const [thrown, setThrown] = useState(0);
  return (
    <div className="relative grid h-52 place-content-center">
      <Sparks key={`${thrown} ${count} ${reach}`} count={count} reach={reach} />
      <Button onClick={() => setThrown(thrown + 1)}>New best</Button>
    </div>
  );
}

export function OfAnotherColor() {
  const [thrown, setThrown] = useState(0);
  return (
    <div className="relative grid h-40 place-content-center">
      <Sparks key={thrown} reach={80} className="text-[#d62f85]" />
      <SideButton aria-label="Favorite" onClick={() => setThrown(thrown + 1)}>
        <Star />
      </SideButton>
    </div>
  );
}
