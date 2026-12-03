import { TPB } from "../../editor/project";
import { gridOf, type Mark, secOf, tickOf } from "../../editor/time";
import type { View } from "./context";

/** where the playhead stays, from the top */
const PLAYHEAD = 0.85;
/** a tick's colour by the coarsest beat division it sits on */
const GRID: Record<number, string> = {
  1: "#fff",
  2: "#e2453c",
  3: "#b25ce0",
  4: "#4f8df5",
  6: "#b8992e",
  8: "#f5d63d",
  12: "#8a7420",
  16: "#6c3b8e",
};
const OTHER = "#777";

/**
 * The time axis the lane and the event tracks share for one frame, in the device pixels of a canvas H high: chart time
 * goes up past the playhead, which stays at `head`. `from` and `to` are the times at the bottom and the top.
 */
export function axis(view: View, now: number, H: number, dpr: number) {
  const head = H * PLAYHEAD;
  const px = view.zoom * dpr;
  return {
    head,
    y: (sec: number) => head - (sec - now) * px,
    sec: (y: number) => now + (head - y) / px,
    from: now - (H - head) / px,
    to: now + head / px,
  };
}
export type Axis = ReturnType<typeof axis>;

/** Draws the playhead from x over w pixels. */
export function drawPlayhead(
  ctx: CanvasRenderingContext2D,
  a: Axis,
  x: number,
  w: number,
  dpr: number,
) {
  ctx.fillStyle = "#8fdcff";
  ctx.fillRect(x, a.head - dpr, w, 2 * dpr);
}

/** Draws the divisor's ticks from x over w pixels, then the playhead. */
export function drawGrid(
  ctx: CanvasRenderingContext2D,
  a: Axis,
  marks: Mark[],
  divisor: number,
  x: number,
  w: number,
  dpr: number,
) {
  const size = TPB / divisor;
  const last = tickOf(marks, a.to);
  for (let tick = Math.ceil(tickOf(marks, a.from) / size) * size; tick <= last; tick += size) {
    const grid = gridOf(tick);
    ctx.fillStyle = GRID[grid] ?? OTHER;
    ctx.fillRect(x, a.y(secOf(marks, tick)) - dpr / 2, w, grid === 1 ? 2 * dpr : dpr);
  }
  drawPlayhead(ctx, a, x, w, dpr);
}
