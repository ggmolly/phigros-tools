import { ArrowLeft, Bar, EdgeButton, Retry, Sliders, Trophy, Users } from "../../../src";
import type { Values } from "../../controls";

export const about =
  "The game's black button at an edge of the screen, to go back, try again or open something.";

export const controls = { edge: ["start", "end"] } as const;

export function Sandbox({ edge }: Values<typeof controls>) {
  return (
    <div className={`-mx-8 flex overflow-hidden ${edge === "end" ? "justify-end" : ""}`}>
      <EdgeButton edge={edge} aria-label="Back">
        <ArrowLeft />
      </EdgeButton>
    </div>
  );
}

export function Back() {
  return (
    <div className="-mx-8 flex items-center gap-4 overflow-hidden">
      <EdgeButton aria-label="Back">
        <ArrowLeft />
      </EdgeButton>
      <span className="text-2xl">Settings</span>
    </div>
  );
}

export function TryAgain() {
  return (
    <div className="-mx-8 flex gap-2 overflow-hidden">
      <EdgeButton aria-label="Try again">
        <Retry />
      </EdgeButton>
      <Bar className="min-h-14">Hard Rock</Bar>
    </div>
  );
}

export function Shortcuts() {
  return (
    <div className="-mx-8 flex justify-end overflow-hidden">
      <EdgeButton edge="end" aria-label="Friends">
        <Users />
      </EdgeButton>
      <EdgeButton edge="end" aria-label="Tournaments">
        <Trophy />
      </EdgeButton>
      <EdgeButton edge="end" aria-label="Settings">
        <Sliders />
      </EdgeButton>
    </div>
  );
}
