import { Badge, Bar, Button, Trophy } from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about = "The slanted glass other things are put on.";

export const controls = { text: "ggmolly", icon: true } as const;

export function Sandbox({ text, icon }: Values<typeof controls>) {
  return (
    <Bar>
      {icon && (
        <Badge className="text-gold">
          <Trophy />
        </Badge>
      )}
      {text}
    </Bar>
  );
}

export function WithSomethingAtItsEnd() {
  return (
    <Bar>
      <span className="flex-1 text-lg">Warmup</span>
      <span className="text-dim">3 songs</span>
      <Button className="min-h-8">Join</Button>
    </Bar>
  );
}

export function Ranking() {
  return (
    <div className="grid gap-2">
      {["text-gold", "text-white", "text-in"].map((color, index) => (
        <Bar key={color}>
          <Badge className={`text-xl ${color}`}>{index + 1}</Badge>
          <span className="flex-1">{SONGS[index]?.name}</span>
          <span className="tabular-nums">{1_000_000 - index * 12_345}</span>
        </Bar>
      ))}
    </div>
  );
}

export function OfAnotherColor() {
  return (
    <div className="grid gap-2">
      <Bar className="plate-glass">Darker</Bar>
      <Bar className="plate-in">A level</Bar>
      <Bar className="min-h-8 px-5 plate-white text-ink text-sm">Thin and white</Bar>
    </div>
  );
}
