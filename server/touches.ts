import { existsSync, readFileSync } from "node:fs";
import {
  BEGAN,
  decodeReplay,
  type Hit,
  judge,
  type ReplayFrame,
  type ReplayHeader,
} from "../src/coo";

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

export function offsetBins(hits: Hit[]) {
  const bins = new Uint16Array(BINS);
  for (const { offset } of hits) {
    if (offset === undefined) continue;
    const bin = Math.floor((offset * 1000 - FROM) / STEP);
    if (bin >= 0 && bin < BINS && bins[bin]! < 65535) bins[bin]!++;
  }
  return bins;
}

// a signed replay judged on its chart file, its touches alone when the file is gone
export function replayTouches(data: Uint8Array, chart: string) {
  const judged = existsSync(chart) ? judge(readFileSync(chart), data, true) : undefined;
  const { header, frames } = judged ?? decodeReplay(data, true);
  return { touches: touchGrid(header, frames), offsets: offsetBins(judged?.result.hits ?? []) };
}

export const bytesOf = (array: Uint16Array) => new Uint8Array(array.buffer);
export const uint16s = (bytes: Uint8Array) =>
  new Uint16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
