import { type Ev, ease } from "../../coo";

type Curve = Pick<Ev, "ease" | "left" | "right" | "x1" | "y1" | "x2" | "y2">;

// the y of a cubic bezier from (0, 0) to (1, 1) at x, found by halving its parameter
function bezier({ x1 = 0, y1 = 0, x2 = 1, y2 = 1 }: Curve, x: number) {
  const at = (a: number, b: number, s: number) =>
    3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (at(x1, x2, mid) < x) lo = mid;
    else hi = mid;
  }
  return at(y1, y2, (lo + hi) / 2);
}

/** an event's progress at p (0 to 1) along its ease, cropped to its `left` to `right` as RPE does */
export function eased(e: Curve, p: number) {
  const f = (x: number) => (e.ease === 0 ? bezier(e, x) : ease(e.ease, x));
  const left = e.left ?? 0;
  const right = e.right ?? 1;
  const a = f(left);
  const b = f(right);
  return b === a ? p : (f(left + (right - left) * p) - a) / (b - a);
}

/** the curve as an SVG path in a 1 by 1 box, y up */
export const curvePath = (e: Curve, steps = 32) =>
  `M${Array.from({ length: steps + 1 }, (_, k) => `${k / steps} ${(1 - eased(e, k / steps)).toFixed(3)}`).join("L")}`;
