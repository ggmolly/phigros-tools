import { Plate } from "../../../src";
import type { Values } from "../../controls";

export const about = "A word on a small plate, such as a level or a role.";

export const controls = { text: "IN", color: ["in", "hd", "ez", "at", "gold"] } as const;

export function Sandbox({ text, color }: Values<typeof controls>) {
  const colors = {
    in: "plate-in",
    hd: "plate-hd",
    ez: "plate-ez",
    at: "plate-at",
    gold: "plate-gold text-ink",
  };
  return <Plate className={`justify-self-center ${colors[color]}`}>{text}</Plate>;
}

export function Levels() {
  return (
    <div className="flex flex-wrap gap-1">
      <Plate className="plate-ez">EZ 1</Plate>
      <Plate className="plate-hd">HD 6</Plate>
      <Plate className="plate-in">IN 12</Plate>
      <Plate className="plate-at">AT 15</Plate>
    </div>
  );
}

export function Roles() {
  return (
    <div className="flex flex-wrap gap-1">
      <Plate className="plate-in">ADMIN</Plate>
      <Plate className="plate-[#d62f85]">&lt;3</Plate>
      <Plate className="plate-gold text-ink">CHARTER</Plate>
    </div>
  );
}

export function Larger() {
  return <Plate className="min-h-12 justify-self-start px-8 plate-in text-2xl">IN 15.7</Plate>;
}
