import { ArrowLeft, EdgeButton } from "../../src";

export default function Back() {
  return (
    <div className="overflow-hidden">
      <EdgeButton aria-label="Back">
        <ArrowLeft />
      </EdgeButton>
    </div>
  );
}
