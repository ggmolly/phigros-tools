import { Button } from "../../src";

export default function ButtonCase() {
  return (
    <div className="flex gap-2.5 px-1">
      <Button className="flex-1">Play</Button>
      <Button look="glass" className="flex-1">
        Cancel
      </Button>
    </div>
  );
}
