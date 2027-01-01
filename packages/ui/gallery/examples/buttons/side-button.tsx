import { useState } from "react";
import { Eye, PlaySolid, SideButton, Star } from "../../../src";
import type { Values } from "../../controls";

export const about =
  "A big white button as the game's Play, side by side at the end of the screen.";

export const controls = { disabled: false } as const;

export function Sandbox({ disabled }: Values<typeof controls>) {
  return (
    <SideButton
      aria-label="Play"
      disabled={disabled}
      className="justify-self-center disabled:opacity-40"
    >
      <PlaySolid />
    </SideButton>
  );
}

export function AtTheEndOfTheScreen() {
  return (
    <div className="-mx-8 flex justify-end gap-2 overflow-hidden">
      <SideButton aria-label="Watch">
        <Eye />
      </SideButton>
      <SideButton aria-label="Favorite">
        <Star />
      </SideButton>
      <SideButton aria-label="Play" className="before:-end-4">
        <PlaySolid />
      </SideButton>
    </div>
  );
}

export function FavoriteOrNot() {
  const [favorite, setFavorite] = useState(false);
  return (
    <SideButton
      aria-label="Favorite"
      aria-pressed={favorite}
      onClick={() => setFavorite(!favorite)}
      className="justify-self-center aria-pressed:plate-gold"
    >
      <Star className={favorite ? "fill-current" : ""} />
    </SideButton>
  );
}
