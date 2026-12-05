// Spasmodic's cover colours, copied by hand so pages don't ship palettes.json: copy them again from
// palettes.json["Spasmodic.姜米條颶風元力上人"] if scripts/build-palettes.ts changes
export const DEFAULT_PALETTE = [
  "#414250",
  "#562e3d",
  "#37444f",
  "#52373c",
  "#533343",
  "#473243",
  "#2e5064",
  "#4c3750",
  "#3b3950",
];

export function fogStyle(palette = DEFAULT_PALETTE): Record<string, string> {
  return Object.fromEntries(palette.map((color, index) => [`--fog-${index}`, color]));
}

export function applyPalette(palette: string[] | undefined) {
  const style = document.documentElement.style;
  (palette ?? DEFAULT_PALETTE).forEach((color, index) => {
    style.setProperty(`--fog-${index}`, color);
  });
}

// [x, y, radiusX, radiusY] as fractions of the page, mirrors `.backdrop` in style.css
export const FOG_LAYOUT: [number, number, number, number][] = [
  [0, 0, 0.55, 0.6],
  [0.5, -0.06, 0.5, 0.5],
  [1, 0, 0.55, 0.6],
  [-0.04, 0.5, 0.45, 0.55],
  [0.5, 0.45, 0.55, 0.5],
  [1.04, 0.5, 0.45, 0.55],
  [0, 1, 0.55, 0.6],
  [0.5, 1.06, 0.5, 0.5],
  [1, 1, 0.55, 0.6],
];
