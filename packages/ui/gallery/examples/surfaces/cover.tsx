import { Cover } from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about = "A picture or a video cut on the slant.";

export const controls = {
  width: { min: 80, max: 480, step: 10, value: 320 },
  height: { min: 40, max: 200, step: 5, value: 160 },
} as const;

export function Sandbox({ width, height }: Values<typeof controls>) {
  return (
    <div style={{ width, height }} className="justify-self-center">
      <Cover className="size-full">
        <img src={SONGS[2]?.cover} alt="Igallta" />
      </Cover>
    </div>
  );
}

export function SideBySide() {
  return (
    <div className="flex gap-2">
      {SONGS.map(({ name, cover }) => (
        <Cover key={name} className="h-24 flex-1">
          <img src={cover} alt={name} />
        </Cover>
      ))}
    </div>
  );
}

export function ThatIsALink() {
  return (
    <a
      href="https://phigros.tools"
      className="w-64 focus-visible:outline-2 focus-visible:outline-glow focus-visible:outline-offset-4"
    >
      <Cover className="h-36 transition-[filter] hover:brightness-125">
        <img src={SONGS[0]?.cover} alt="Glaciaxion" />
      </Cover>
    </a>
  );
}
