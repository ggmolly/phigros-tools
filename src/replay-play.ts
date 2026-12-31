import {
  CHALLENGE,
  type Hit,
  type Judgement,
  lifted,
  type RawChart,
  type ReplayFrame,
  type ReplayHeader,
  type Result,
  windowsOf,
} from "./coo";
import { type Chart, countUpTo } from "./player/chart";
import type { Play } from "./player/render";

// like the taps mod (mod/mods/taps.lua): an outlined diamond, yellow on the frame it lands, fading out once lifted
const TAP = 0.05; // of the screen's height
const OUTLINE = 0.0065;
const FADE = 0.35; // seconds of song time
const TRAIL = 0.2; // how long a finger's path stays behind it
const LANDED = "255 217 77";
const HELD = "255 255 255";

// the recorded screen has its origin at the bottom left
export function drawFingers(header: ReplayHeader, frames: ReplayFrame[]) {
  return (ctx: CanvasRenderingContext2D, t: number, W: number, H: number) => {
    const screenX = (x: number) => (x / header.width) * W;
    const screenY = (y: number) => (1 - y / header.height) * H;
    const diamond = (x: number, y: number, rgb: string, alpha: number) => {
      ctx.save();
      ctx.translate(screenX(x), screenY(y));
      ctx.rotate(Math.PI / 4);
      const outer = ((TAP + OUTLINE) / 2) * H;
      const inner = (TAP / 2) * H;
      ctx.fillStyle = `rgb(0 0 0 / ${0.55 * alpha})`;
      ctx.fillRect(-outer, -outer, outer * 2, outer * 2);
      ctx.fillStyle = `rgb(${rgb} / ${0.9 * alpha})`;
      ctx.fillRect(-inner, -inner, inner * 2, inner * 2);
      ctx.restore();
    };
    const index = countUpTo(frames, t, (frame) => frame.t) - 1;
    if (index < 0) return;
    // one segment per frame, thinner and fainter with age
    let start = index;
    while (start > 0 && frames[start - 1]!.t > t - TRAIL) start--;
    const last = new Map<number, { x: number; y: number }>();
    ctx.lineCap = "round";
    ctx.strokeStyle = "#fff";
    for (let i = Math.max(0, start - 1); i <= index; i++) {
      const fade = 1 - (t - frames[i]!.t) / TRAIL;
      for (const { id, phase, x, y } of frames[i]!.touches) {
        const from = phase === 0 ? undefined : last.get(id);
        if (from && fade > 0) {
          ctx.globalAlpha = 0.5 * fade;
          ctx.lineWidth = TAP * 0.5 * H * fade;
          ctx.beginPath();
          ctx.moveTo(screenX(from.x), screenY(from.y));
          ctx.lineTo(screenX(x), screenY(y));
          ctx.stroke();
        }
        if (lifted(phase)) last.delete(id);
        else last.set(id, { x, y });
      }
    }
    ctx.globalAlpha = 1;
    // oldest first so newer ones draw on top
    let from = index;
    while (from > 0 && frames[from - 1]!.t > t - FADE) from--;
    for (let i = from; i <= index; i++)
      for (const touch of frames[i]!.touches)
        if (lifted(touch.phase)) diamond(touch.x, touch.y, HELD, 1 - (t - frames[i]!.t) / FADE);
    const frame = frames[index]!;
    if (t - frame.t > 0.1) return;
    for (const touch of frame.touches)
      if (!lifted(touch.phase)) diamond(touch.x, touch.y, touch.phase === 0 ? LANDED : HELD, 1);
  };
}

// a line's parsed notes are its notes above, then below
export function toPlay(
  raw: RawChart,
  chart: Chart,
  result: Result,
  { challenge, mods, score }: ReplayHeader,
): Play & { hits: Chart["hits"] } {
  const judged: Play["judged"] = new Map();
  const hits: Chart["hits"] = [];
  const noteOf = ({ line, below, index }: Hit) =>
    chart.lines[line]!.notes[(below ? raw.judgeLineList[line]!.notesAbove.length : 0) + index]!;
  for (const hit of result.hits) {
    const note = noteOf(hit);
    judged.set(note, { judgement: hit.judgement, hit: hit.hit, end: hit.t });
    if (hit.hit !== undefined && hit.judgement !== "bad" && hit.judgement !== "miss")
      hits.push({ sec: hit.hit, type: note.type, sound: note.sound });
  }
  hits.sort((a, b) => a.sec - b.sec);
  const KINDS = ["perfect", "good", "bad", "miss"] as const;
  const byTime = [...result.hits].sort((a, b) => a.t - b.t);
  const counts: [number, number, number, number][] = [];
  for (const hit of byTime) {
    const next = [...(counts.at(-1) ?? [0, 0, 0, 0])] as [number, number, number, number];
    next[KINDS.indexOf(hit.judgement)]!++;
    counts.push(next);
  }
  const most = score === result.frozen ? score : Infinity;
  const maxcombo: number[] = [];
  for (const [, combo] of result.timeline) maxcombo.push(Math.max(maxcombo.at(-1) ?? 0, combo));
  const state = (t: number) => {
    const step = countUpTo(result.timeline, t, ([time]) => time) - 1;
    const entry = result.timeline[step];
    return {
      combo: entry?.[1] ?? 0,
      score: Math.min(entry?.[2] ?? 0, most),
      maxcombo: maxcombo[step] ?? 0,
      counts: counts[countUpTo(byTime, t, (hit) => hit.t) - 1] ?? [0, 0, 0, 0],
    };
  };
  const timing: Play["timing"] = [];
  let average = 0;
  for (const hit of [...result.hits].sort((a, b) => (a.hit ?? a.t) - (b.hit ?? b.t))) {
    if (hit.offset === undefined || hit.judgement === "miss") continue;
    average = average * 0.9 + hit.offset * 1000 * 0.1;
    timing.push({
      at: hit.hit ?? hit.t,
      ms: hit.offset * 1000,
      judgement: hit.judgement,
      average,
      type: noteOf(hit).type,
    });
  }
  const windows = (challenge ? CHALLENGE : windowsOf(mods)).map(
    (window) => window * 1000,
  ) as Play["windows"];
  return { judged, state, hits, timing, windows, mods };
}

/** mistakes this close to the one before are one, in seconds */
const MISTAKE_GAP = 1;

/** where a play's combo broke, or its goods when it never did, in the order they happened */
export function mistakesOf(play: Play) {
  const notes = [...play.judged.values()].filter((note) => note.judgement !== "perfect");
  const breaks = notes.filter((note) => note.judgement !== "good");
  const mistakes: { at: number; judgements: Judgement[] }[] = [];
  let last = Number.NEGATIVE_INFINITY;
  const at = (note: (typeof notes)[number]) => note.hit ?? note.end;
  for (const note of (breaks.length ? breaks : notes).sort((a, b) => at(a) - at(b))) {
    if (at(note) - last > MISTAKE_GAP) mistakes.push({ at: at(note), judgements: [] });
    mistakes.at(-1)!.judgements.push(note.judgement);
    last = at(note);
  }
  return mistakes;
}
