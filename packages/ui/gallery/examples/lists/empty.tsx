import { Button, Empty, Search, Spinner, Star } from "../../../src";
import type { Values } from "../../controls";

export const about = "What's shown when there's nothing yet.";

export const controls = { text: "No favorite yet", button: "Pick one" } as const;

export function Sandbox({ text, button }: Values<typeof controls>) {
  return (
    <Empty>
      <Star />
      {text}
      <Button>{button}</Button>
    </Empty>
  );
}

export function NothingFound() {
  return (
    <Empty>
      <Search />
      No song has that name
    </Empty>
  );
}

export function StillLoading() {
  return (
    <Empty>
      <Spinner>Loading</Spinner>
      Loading your plays
    </Empty>
  );
}
