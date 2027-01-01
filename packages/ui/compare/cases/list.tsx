import { List, ListItem, ListRow } from "../../src";

const ROWS = Array.from({ length: 12 }, (_, index) => index + 1);

export default function ListCase() {
  return (
    <List className="mx-8 h-62">
      {ROWS.map((row) => (
        <ListItem key={row}>
          <ListRow />
        </ListItem>
      ))}
    </List>
  );
}
