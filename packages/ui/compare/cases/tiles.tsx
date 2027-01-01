import { Stat, StatLabel, Stats, StatValue } from "../../src";

export default function TilesCase() {
  return (
    <Stats className="px-1">
      <Stat className="grow-2">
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
