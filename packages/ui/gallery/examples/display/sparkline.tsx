import { Sparkline, Stat, StatLabel, Stats, StatValue } from "../../../src";
import type { Values } from "../../controls";

export const about = "How values went, small enough for a cell or a stat.";

export const controls = { values: { min: 2, max: 60, value: 24 } } as const;

export function Sandbox({ values }: Values<typeof controls>) {
  return (
    <Sparkline
      aria-label="Plays per day"
      values={Array.from(
        { length: values },
        (_, index) => 10 + 6 * Math.sin(index / 2) + (index % 3),
      )}
      className="justify-self-center text-glow"
    />
  );
}

export function InAStat() {
  return (
    <Stats>
      <Stat>
        <StatLabel>
          RKS
          <Sparkline values={[15.1, 15.1, 15.4, 15.6, 15.9, 16.2]} low={15} className="w-full" />
        </StatLabel>
        <StatValue className="text-2xl">16.20</StatValue>
      </Stat>
      <Stat>
        <StatLabel>
          Plays
          <Sparkline values={[4, 9, 2, 0, 7, 12]} className="w-full" />
        </StatLabel>
        <StatValue className="text-2xl">34</StatValue>
      </Stat>
    </Stats>
  );
}
