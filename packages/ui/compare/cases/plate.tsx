import { Plate } from "../../src";

export default function PlateCase() {
  return (
    <div className="flex gap-3 px-2.5">
      <Plate className="plate-ez">EZ</Plate>
      <Plate className="plate-hd">HD</Plate>
      <Plate className="plate-in">IN</Plate>
      <Plate className="plate-at">AT</Plate>
    </div>
  );
}
