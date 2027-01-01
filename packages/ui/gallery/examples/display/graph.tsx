import {
  Graph,
  GraphBar,
  GraphBars,
  GraphKey,
  GraphLabels,
  GraphLegend,
  GraphLine,
  GraphPart,
  GraphRule,
  GraphTip,
  ticksOf,
} from "../../../src";
import type { Values } from "../../controls";

export const about =
  "Values as a line or as columns, which the pointer and the arrow keys read one by one.";

export const controls = { values: { min: 2, max: 60, value: 20 }, area: true } as const;

export function Sandbox({ values, area }: Values<typeof controls>) {
  const plays = Array.from(
    { length: values },
    (_, index) => 95 + 3 * Math.sin(index / 2) + Math.cos(index * 1.7),
  );
  const ticks = ticksOf(Math.min(...plays), Math.max(...plays));
  return (
    <Graph
      aria-label="Accuracy of the last plays"
      low={ticks[0]}
      high={ticks.at(-1) ?? 100}
      count={values}
    >
      {ticks.map((tick) => (
        <GraphRule key={tick} value={tick}>
          {tick}%
        </GraphRule>
      ))}
      <GraphLine values={plays} area={area} className="text-glow" />
      <GraphTip>{(index) => `Play ${index + 1}: ${plays[index]?.toFixed(2)}%`}</GraphTip>
    </Graph>
  );
}

export function Columns() {
  const days = [
    { name: "Mon", IN: 4, HD: 2 },
    { name: "Tue", IN: 7, HD: 1 },
    { name: "Wed", IN: 2, HD: 5 },
    { name: "Thu", IN: 6, HD: 3 },
  ];
  return (
    <div>
      <Graph aria-label="Plays per day" high={10} count={days.length}>
        {[5, 10].map((tick) => (
          <GraphRule key={tick} value={tick}>
            {tick}
          </GraphRule>
        ))}
        <GraphBars>
          {days.map((day) => (
            <GraphBar key={day.name}>
              <GraphPart value={day.IN} className="bg-in" />
              <GraphPart value={day.HD} className="bg-hd" />
            </GraphBar>
          ))}
        </GraphBars>
        <GraphTip>
          {(index) => `${days[index]?.name}: IN ${days[index]?.IN}, HD ${days[index]?.HD}`}
        </GraphTip>
      </Graph>
      <GraphLabels>
        {days.map(({ name }) => (
          <span key={name}>{name}</span>
        ))}
      </GraphLabels>
      <GraphLegend>
        <GraphKey className="plate-in">IN</GraphKey>
        <GraphKey className="plate-hd">HD</GraphKey>
      </GraphLegend>
    </div>
  );
}

export function TwoLines() {
  const mine = [14.1, 14.3, 14.2, 14.8, 15.1];
  const theirs = [14.6, 14.6, 14.7, 14.7, 14.9];
  return (
    <div>
      <Graph aria-label="RKS of two players" low={14} high={15.5} count={5}>
        {[14.5, 15, 15.5].map((tick) => (
          <GraphRule key={tick} value={tick}>
            {tick}
          </GraphRule>
        ))}
        <GraphLine values={mine} className="text-gold" />
        <GraphLine values={theirs} className="text-glow" />
        <GraphTip>{(index) => `${mine[index]} and ${theirs[index]}`}</GraphTip>
      </Graph>
      <GraphLegend>
        <GraphKey className="plate-gold">ggmolly</GraphKey>
        <GraphKey className="plate-glow">Umbrella</GraphKey>
      </GraphLegend>
    </div>
  );
}
