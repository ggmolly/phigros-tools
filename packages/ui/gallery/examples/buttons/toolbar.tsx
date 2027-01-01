import { useState } from "react";
import { Search, Sliders, Star, Toolbar, ToolbarButton } from "../../../src";
import type { Values } from "../../controls";

export const about = "The dark strip over the song list, its buttons an icon over a word.";

export const controls = { first: "Favorites", second: "Settings" } as const;

export function Sandbox({ first, second }: Values<typeof controls>) {
  return (
    <Toolbar aria-label="Songs" className="justify-self-center">
      <ToolbarButton>
        <Star />
        {first}
      </ToolbarButton>
      <ToolbarButton>
        <Sliders />
        {second}
      </ToolbarButton>
    </Toolbar>
  );
}

export function WithTextBesideIt() {
  const [sort, setSort] = useState("Level");
  return (
    <Toolbar aria-label="Songs" className="justify-self-start">
      <button
        type="button"
        onClick={() => setSort(sort === "Level" ? "Name" : "Level")}
        className="min-w-20 cursor-pointer px-4 text-start hover:text-glow focus-visible:outline-2 focus-visible:outline-glow"
      >
        <span className="block text-xs">Sort by</span>
        {sort}
      </button>
      <ToolbarButton>
        <Search />
        Search
      </ToolbarButton>
      <ToolbarButton>
        <Star />
        Favorites
      </ToolbarButton>
    </Toolbar>
  );
}
