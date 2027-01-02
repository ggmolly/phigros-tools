"use no memo";

import { catalogSongs } from "../../src/catalog";
import type { DiscordSettings } from "../../src/discord";
import { DEFAULT_PALETTE } from "../../src/palettes";
import type { PlayerProfile } from "../../src/plays";
import { songPalette } from "../../src/song-palettes";
import { backdropHeight, Frame, fogOf, RH, RW } from "./draw";

// how the public bot's cards look: the viewer's /settings choose it, whoever the card shows
export interface Theme {
  palette: string[];
  accent: string;
  stars: boolean;
}

const NIGHT = [
  "#0b1026",
  "#121a3a",
  "#1a1440",
  "#0a0f24",
  "#101736",
  "#1b1e4a",
  "#090c1c",
  "#141033",
  "#0d1430",
];

export function themeOf(settings: DiscordSettings, profile?: PlayerProfile): Theme {
  if (settings.theme === "star") return { palette: NIGHT, accent: "#f5c94a", stars: true };
  const song =
    settings.background === "random"
      ? catalogSongs[Math.floor(Math.random() * catalogSongs.length)]!.id
      : (settings.background ?? (profile?.background || profile?.top[0]?.song));
  return {
    palette: (song && songPalette(song)) || DEFAULT_PALETTE,
    accent: "#8fdcff",
    stars: false,
  };
}

// a card over the fog of its theme, and its stars
export async function Themed({
  theme,
  seed,
  width = RW,
  height = RH,
  children,
}: {
  theme: Theme;
  seed: string;
  width?: number;
  height?: number;
  children: React.ReactNode;
}) {
  return (
    <Frame
      date={new Date()}
      backdrop={await fogOf(theme.palette, width, backdropHeight(width))}
      width={width}
      height={height}
    >
      {theme.stars && <Stars seed={seed} width={width} height={height} />}
      {children}
    </Frame>
  );
}

// a fixed sky per seed, so the same card draws the same stars
function Stars({ seed, width, height }: { seed: string; width: number; height: number }) {
  return (
    <>
      {Array.from({ length: 40 }, (_, i) => {
        const h = Number(BigInt.asUintN(32, BigInt(Bun.hash(`${seed}${i}`))));
        const size = 2 + (h % 3);
        return (
          <div
            key={h}
            style={{
              position: "absolute",
              left: ((h >>> 2) % 1000) * (width / 1000),
              top: ((h >>> 12) % 1000) * (height / 1000),
              width: size,
              height: size,
              borderRadius: size,
              background: "#fff",
              opacity: 0.25 + ((h >>> 22) % 56) / 100,
            }}
          />
        );
      })}
    </>
  );
}
