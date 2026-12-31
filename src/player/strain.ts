import { SECTION } from "../coo";

/** `count` bars from 0 to 1 of how hard a chart is between two of its times, the hardest of them at 1 */
export function strainBars(strains: Float64Array, start: number, end: number, count: number) {
  const bars = new Array<number>(count).fill(0);
  strains.forEach((strain, i) => {
    const bar = Math.floor((((i + 0.5) * SECTION - start) / (end - start)) * count);
    if (bar < count) bars[bar] = Math.max(bars[bar]!, strain);
  });
  const top = Math.max(...bars);
  return bars.map((strain) => strain && strain / top);
}

/** the bars as an SVG path, each 10 wide and 100 high at most */
export const barsPath = (bars: number[]) =>
  bars.map((bar, i) => (bar ? `M${i * 10 + 1} ${100 - 100 * bar}h8V100h-8Z` : "")).join("");
