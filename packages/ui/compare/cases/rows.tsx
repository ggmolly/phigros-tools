import { Cover, List, ListButton, ListItem } from "../../src";
import { SONGS } from "../songs";

export default function Rows() {
  return (
    <List className="mx-8">
      {SONGS.map(([name, composer, id]) => (
        <ListItem key={id}>
          <ListButton>
            <Cover className="-ms-6 h-12 w-22">
              <img src={`/covers/${id}.avif`} alt="" />
            </Cover>
            <span className="flex-1 text-lg">{name}</span>
            <span className="text-dim">{composer}</span>
          </ListButton>
        </ListItem>
      ))}
    </List>
  );
}
