import { Button, Empty, Star } from "../../src";

export default function RowsEmpty() {
  return (
    <Empty className="h-62">
      <Star />
      <p>No favorite yet</p>
      <Button>Pick one</Button>
    </Empty>
  );
}
