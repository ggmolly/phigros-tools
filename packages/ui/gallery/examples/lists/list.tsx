import { useState } from "react";
import {
  ArrowPlate,
  ArrowRight,
  Cover,
  List,
  ListButton,
  ListItem,
  ListLink,
  ListRow,
} from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about = "Rows going down the slant. Give a long one a height, it scrolls along it.";

export const controls = { rows: { min: 1, max: 30, value: 12 } } as const;

export function Sandbox({ rows }: Values<typeof controls>) {
  return (
    <List className="mx-8 max-h-72">
      {Array.from({ length: rows }, (_, index) => (
        <ListItem key={index}>
          <ListRow>Row {index + 1}</ListRow>
        </ListItem>
      ))}
    </List>
  );
}

export function Songs() {
  const [open, setOpen] = useState("Credits");
  return (
    <List className="mx-8">
      {SONGS.map(({ name, composer, cover }) => (
        <ListItem key={name}>
          <ListButton aria-current={name === open} onClick={() => setOpen(name)}>
            <Cover className="-ms-6 h-12 w-16 sm:w-22">
              <img src={cover} alt="" />
            </Cover>
            <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-4">
              <span className="text-lg">{name}</span>
              <span className="text-dim">{composer}</span>
            </span>
          </ListButton>
        </ListItem>
      ))}
    </List>
  );
}

export function Ranking() {
  return (
    <List ordered className="mx-8">
      {["Umbrella", "ggmolly", "srxomoiden"].map((player, index) => (
        <ListItem key={player}>
          <ListRow>
            <span className="w-6 text-gold text-xl">{index + 1}</span>
            <span className="flex-1">{player}</span>
            <span className="tabular-nums">{1_000_000 - index * 4_321}</span>
          </ListRow>
        </ListItem>
      ))}
    </List>
  );
}

export function Links() {
  return (
    <List className="mx-8">
      {["Profile", "Songs", "Rooms"].map((name) => (
        <ListItem key={name}>
          <ListLink href="https://phigros.tools">
            <span className="flex-1">{name}</span>
            <ArrowPlate>
              <ArrowRight className="size-5" />
            </ArrowPlate>
          </ListLink>
        </ListItem>
      ))}
    </List>
  );
}

export function ShowMore() {
  const [count, setCount] = useState(3);
  return (
    <List className="mx-8 max-h-80">
      {Array.from({ length: count }, (_, index) => (
        <ListItem key={index}>
          <ListRow>Play {index + 1}</ListRow>
        </ListItem>
      ))}
      <ListItem>
        <ListButton className="justify-center" onClick={() => setCount(count + 3)}>
          Show more
        </ListButton>
      </ListItem>
    </List>
  );
}
