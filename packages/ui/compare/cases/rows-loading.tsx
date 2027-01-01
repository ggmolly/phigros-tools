import { Empty, Spinner } from "../../src";

export default function RowsLoading() {
  return (
    <Empty className="h-37">
      <Spinner>Loading</Spinner>
    </Empty>
  );
}
