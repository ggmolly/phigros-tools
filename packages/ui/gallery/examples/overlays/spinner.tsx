import { Spinner } from "../../../src";
import type { Values } from "../../controls";

export const about = "Turns while something loads.";

export const controls = { size: { min: 16, max: 96, step: 4, value: 48 } } as const;

export function Sandbox({ size }: Values<typeof controls>) {
  return (
    <Spinner style={{ width: size, height: size }} className="justify-self-center">
      Loading
    </Spinner>
  );
}

export function Colors() {
  return (
    <div className="flex gap-6">
      <Spinner>Loading</Spinner>
      <Spinner className="text-gold">Loading</Spinner>
      <Spinner className="text-glow">Loading</Spinner>
      <Spinner className="text-dim">Loading</Spinner>
    </div>
  );
}

export function BesideAText() {
  return (
    <p className="flex items-center gap-3">
      <Spinner className="size-5">Loading</Spinner>
      Looking for an opponent
    </p>
  );
}
