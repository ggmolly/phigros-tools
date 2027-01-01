import {
  Graph,
  GraphBar,
  GraphBars,
  GraphKey,
  GraphLabels,
  GraphLegend,
  GraphPart,
  GraphRule,
  GraphTip,
} from "../../src";

const DAYS = [
  { name: "Mon", IN: 4, HD: 2 },
  { name: "Tue", IN: 7, HD: 1 },
  { name: "Wed", IN: 2, HD: 5 },
];

export default function GraphBarsCase() {
  return (
    <div>
      <Graph aria-label="Plays per day" high={10} count={DAYS.length} className="h-20">
        {[5, 10].map((tick) => (
          <GraphRule key={tick} value={tick}>
            {tick}
          </GraphRule>
        ))}
        <GraphBars>
          {DAYS.map((day) => (
            <GraphBar key={day.name}>
              <GraphPart value={day.IN} className="bg-in" />
              <GraphPart value={day.HD} className="bg-hd" />
            </GraphBar>
          ))}
        </GraphBars>
        <GraphTip>
          {(index) => {
            const day = DAYS[index]!;
            return `${day.name}: IN ${day.IN}, HD ${day.HD}`;
          }}
        </GraphTip>
      </Graph>
      <GraphLabels>
        {DAYS.map((day) => (
          <span key={day.name}>{day.name}</span>
        ))}
      </GraphLabels>
      <GraphLegend>
        <GraphKey className="plate-in">IN</GraphKey>
        <GraphKey className="plate-hd">HD</GraphKey>
      </GraphLegend>
    </div>
  );
}
