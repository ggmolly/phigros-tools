import { useState } from "react";
import { Segment, Segments } from "../../src";

const SORTS = ["Date", "Score", "Name"] as const;

export default function SegmentsCase() {
  const [sort, setSort] = useState<(typeof SORTS)[number]>("Date");
  return (
    <Segments aria-label="Sort by">
      {SORTS.map((each) => (
        <Segment key={each} checked={each === sort} onChange={() => setSort(each)}>
          {each}
        </Segment>
      ))}
    </Segments>
  );
}
