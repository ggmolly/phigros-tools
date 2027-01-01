import { Graph, GraphLabels, GraphLine, GraphRule, GraphTip, ticksOf } from "../../src";

const VALUES = [92.1, 94.6, 93.8, 97.9, 99.2];

export default function GraphCase() {
  const ticks = ticksOf(Math.min(...VALUES), Math.max(...VALUES));
  return (
    <div>
      <Graph
        aria-label="Accuracy of the last 5 plays, from 92.1 to 99.2"
        low={ticks[0]}
        high={ticks.at(-1)!}
        count={VALUES.length}
        className="h-20"
      >
        {ticks.map((tick) => (
          <GraphRule key={tick} value={tick}>
            {tick}
          </GraphRule>
        ))}
        <GraphLine values={VALUES} area />
        <GraphTip>{(index) => `Play ${index + 1}: ${VALUES[index]}%`}</GraphTip>
      </Graph>
      <GraphLabels>
        {VALUES.map((value, index) => (
          <span key={value}>{index + 1}</span>
        ))}
      </GraphLabels>
    </div>
  );
}
