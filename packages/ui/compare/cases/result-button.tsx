import { Button, EdgeButton, Retry } from "../../src";

export default function ResultButton() {
  return (
    <div className="flex gap-3 overflow-hidden pt-2">
      <EdgeButton aria-label="Retry">
        <Retry />
      </EdgeButton>
      <Button look="glass" className="min-h-14">
        Again
      </Button>
    </div>
  );
}
