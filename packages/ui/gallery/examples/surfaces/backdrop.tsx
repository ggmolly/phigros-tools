import { Backdrop } from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about = "A faded picture behind a page or a box.";

export const controls = { song: ["Glaciaxion", "Credits", "Igallta"] } as const;

export function Sandbox({ song }: Values<typeof controls>) {
  return (
    <div className="relative isolate grid h-48 content-end p-5">
      <Backdrop src={SONGS.find((each) => each.name === song)?.cover} />
      <span className="text-3xl">{song}</span>
    </div>
  );
}

export function BrighterAndBlurred() {
  return (
    <div className="relative isolate grid h-48 place-content-center overflow-hidden text-2xl">
      <Backdrop src={SONGS[3]?.cover} className="scale-110 opacity-60 blur-md" />
      Distorted Fate
    </div>
  );
}
