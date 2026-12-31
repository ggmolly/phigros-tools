import { existsSync, readFileSync } from "node:fs";
import { decodePhc, decodeReplay, type Hit, judge } from "../src/coo";
import { offsetBins, touchGrid } from "../src/touches";

// how late each note of a chart was hit in tenths of a millisecond, in the order of its file
const NONE = -32768; // missed, or a drag or a flick, which have no offset
export function noteOffsets(phc: Uint8Array, hits: Hit[]) {
  let notes = 0;
  const lines = decodePhc(phc).judgeLineList.map(({ notesAbove, notesBelow }) => {
    const above = notes;
    const below = above + notesAbove.length;
    notes = below + notesBelow.length;
    return [above, below] as const;
  });
  const list = new Int16Array(notes).fill(NONE);
  for (const { line, below, index, offset } of hits)
    if (offset !== undefined) list[lines[line]![+below]! + index] = Math.round(offset * 10_000);
  return list;
}

// whether two plays' noteOffsets are of one play: they correlate up to 0.78 for a player's own plays, 0.6 for others',
// 1 for a copy (0.95 with 5 ms of noise). past 0.8 by 6 sigmas of Fisher's z, so fewer notes in common need more
export function copies(a: Int16Array, b: Int16Array) {
  let [n, x, y, xx, yy, xy] = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < a.length && i < b.length; i++) {
    const [p, q] = [a[i]!, b[i]!];
    if (p === NONE || q === NONE) continue;
    n++;
    x += p;
    y += q;
    xx += p * p;
    yy += q * q;
    xy += p * q;
  }
  const r = (n * xy - x * y) / Math.sqrt((n * xx - x * x) * (n * yy - y * y));
  return (Math.atanh(Math.min(1, r)) - Math.atanh(0.8)) * Math.sqrt(n - 3) > 6;
}

// a signed replay judged on its chart file, its touches alone when the file is gone
export function replayTouches(data: Uint8Array, chart: string) {
  const judged = existsSync(chart) ? judge(readFileSync(chart), data, true) : undefined;
  const { header, frames } = judged ?? decodeReplay(data, true);
  const hits = judged?.result.hits ?? [];
  return { touches: touchGrid(header, frames), offsets: offsetBins(hits), hits };
}

export const bytesOf = (array: Uint16Array | Int16Array) => new Uint8Array(array.buffer);
// copied first, as a view may start at an odd byte
export const uint16s = (bytes: Uint8Array) => new Uint16Array(new Uint8Array(bytes).buffer);
export const int16s = (bytes: Uint8Array) => new Int16Array(new Uint8Array(bytes).buffer);
