import { useState } from "react";
import { Cross, Eye, Play, Tile, Tiles, Trophy, Users } from "../../../src";
import type { Values } from "../../controls";

export const about = "Things to do, an icon over a word each.";

export const controls = { text: "Watch", disabled: false } as const;

export function Sandbox({ text, disabled }: Values<typeof controls>) {
  return (
    <Tiles>
      <Tile disabled={disabled}>
        <Eye className="text-green" />
        {text}
      </Tile>
      <Tile>
        <Users className="text-glow" />
        Profile
      </Tile>
      <Tile>
        <Cross className="text-red" />
        Remove
      </Tile>
    </Tiles>
  );
}

export function OnePicked() {
  const [picked, setPicked] = useState("Play");
  const tiles = [
    { name: "Play", Icon: Play },
    { name: "Watch", Icon: Eye },
    { name: "Compete", Icon: Trophy },
  ];
  return (
    <Tiles>
      {tiles.map(({ name, Icon }) => (
        <Tile
          key={name}
          aria-pressed={name === picked}
          onClick={() => setPicked(name)}
          className="aria-pressed:plate-white aria-pressed:text-ink"
        >
          <Icon />
          {name}
        </Tile>
      ))}
    </Tiles>
  );
}
