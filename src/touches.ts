import { BEGAN, type Hit, type ReplayFrame, type ReplayHeader } from "./coo";

// where a replay's fingers came down on a 32×18 grid of the screen, row 0 at the bottom, and its hits' offsets in
// 4 ms bins from 180 ms early to 180 ms late (the worker keeps both on the replay's row)
export const GX = 32;
export const GY = 18;
export const BINS = 90;
export const STEP = 4;
export const FROM = -180;

export function touchGrid(
  { width, height }: Pick<ReplayHeader, "width" | "height">,
  frames: ReplayFrame[],
) {
  const grid = new Uint16Array(GX * GY);
  for (const frame of frames)
    for (const touch of frame.touches) {
      if (touch.phase !== BEGAN) continue;
      const gx = Math.min(GX - 1, Math.floor((touch.x / width) * GX));
      const gy = Math.min(GY - 1, Math.floor((touch.y / height) * GY));
      const cell = gy * GX + gx;
      if (gx >= 0 && gy >= 0 && grid[cell]! < 65535) grid[cell]!++;
    }
  return grid;
}

export function offsetBins(hits: Hit[], from = FROM) {
  const bins = new Uint16Array((-2 * from) / STEP);
  for (const { offset } of hits) {
    if (offset === undefined) continue;
    const bin = Math.floor((offset * 1000 - from) / STEP);
    if (bin >= 0 && bin < bins.length && bins[bin]! < 65535) bins[bin]!++;
  }
  return bins;
}

/** how strongly each cell of a touchGrid shows, in eighths of the most touched one's */
export function heatOf(grid: Iterable<number>) {
  const most = Math.max(1, ...grid);
  return Array.from(grid, (touches) => Math.round(Math.sqrt(touches / most) * 8));
}
