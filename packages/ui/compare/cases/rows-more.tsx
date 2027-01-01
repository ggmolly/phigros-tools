import { useState } from "react";
import { List, ListButton, ListItem, ListRow } from "../../src";

export default function RowsMore() {
  const [count, setCount] = useState(2);
  return (
    <List className="mx-8 max-h-62">
      {Array.from({ length: count }, (_, index) => `Row ${index + 1}`).map((name) => (
        <ListItem key={name}>
          <ListRow className="text-lg">{name}</ListRow>
        </ListItem>
      ))}
      <ListItem>
        <ListButton className="justify-center" onClick={() => setCount(count + 2)}>
          Show more
        </ListButton>
      </ListItem>
    </List>
  );
}
