import { Stat, StatLabel, Stats, StatValue } from "../../../src";
import type { Values } from "../../controls";

export const about = "Numbers and facts on plates, side by side.";

export const controls = { value: "98.52%", label: "Accuracy" } as const;

export function Sandbox({ value, label }: Values<typeof controls>) {
  return (
    <Stats>
      <Stat>
        <StatLabel>{label}</StatLabel>
        <StatValue>{value}</StatValue>
      </Stat>
      <Stat>
        <StatLabel>Level</StatLabel>
        <StatValue>15.8</StatValue>
      </Stat>
    </Stats>
  );
}

export function OneWiderThanTheOthers() {
  return (
    <Stats>
      <Stat className="flex-3">
        <StatLabel>Charter</StatLabel>
        <StatValue>Umbrella</StatValue>
      </Stat>
      <Stat>
        <StatLabel>Accuracy</StatLabel>
        <StatValue>98.52%</StatValue>
      </Stat>
      <Stat>
        <StatLabel>Level</StatLabel>
        <StatValue>15.8</StatValue>
      </Stat>
    </Stats>
  );
}

export function BigAndColored() {
  return (
    <Stats>
      {[
        { name: "Perfect", count: 1204, color: "text-perfect" },
        { name: "Good", count: 12, color: "text-glow" },
        { name: "Miss", count: 1, color: "text-red" },
      ].map(({ name, count, color }) => (
        <Stat key={name} className="py-2">
          <StatLabel>{name}</StatLabel>
          <StatValue className={`text-3xl ${color}`}>{count}</StatValue>
        </Stat>
      ))}
    </Stats>
  );
}
