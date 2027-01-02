import { type ReplayClocks, type ReplayFrame, type Result, rateOf } from "../src/coo";

// what a replay's frames and clocks tell of how it was played, which the worker refuses cheated ones by and admins read

// the median of song time over real time per frame where the song moved, within 1.2% of the played speed on every
// device seen. a play the song never moved in has nothing to tell
export function pace(frames: ReplayFrame[]) {
  const steps = frames.slice(1).flatMap((frame, i) => {
    const step = frame.t - frames[i]!.t;
    return step > 0 ? [step / frame.dt] : [];
  });
  return steps.sort((a, b) => a - b)[steps.length >> 1] ?? 1;
}
export const PACE = 0.02;
// the song's time stays at 1e-5 until its music plays, as STARTED of mod/phigrospp/lua/replay.lua
const STARTED = 1e-4;
const started = (frames: ReplayFrame[]) =>
  Math.max(
    1,
    frames.findIndex(({ t }) => t > STARTED),
  );

// the seconds the song fell behind its frames in the windows where it lost over 5% (4% at most in 241 real plays):
// the median above misses a song slowed for less than half of its frames
const WINDOW = 2;
const SLOW = 0.05;
export const BEHIND = 1;
// the 3, 2, 1 of a resume, which iOS games before 1.9.5 don't mark as still: a song that stood that long isn't behind
// for it, unless notes were judged there (`hits`, when the replay was judged)
const COUNTDOWN = 3;
export function behind(frames: ReplayFrame[], rate: number, hits: Result["hits"] = []) {
  const last = frames.findLastIndex((frame, i) => i > 0 && frame.t > frames[i - 1]!.t);
  const judged = new Set(hits.map(({ t }) => t));
  let late = 0;
  let song = 0;
  let real = 0;
  let stood = 0;
  for (let i = started(frames); i <= last; i++) {
    const { t, dt, still } = frames[i]!;
    const before = frames[i - 1]!.t;
    if (t === before) {
      if (!still) stood += dt;
      continue;
    }
    song += (t - before) / rate;
    real += dt + (stood >= COUNTDOWN && !judged.has(before) ? 0 : stood);
    stood = 0;
    if (real < WINDOW && i < last) continue;
    // written so that a NaN counts
    if (!(real - song <= real * SLOW)) late += real - song;
    song = 0;
    real = 0;
  }
  return late;
}

// a stream's parts are marked still each on its own: one cut from the resume it follows misses the rest of its 3, 2, 1
export function stillAcross(frames: ReplayFrame[]) {
  for (let i = 1; i < frames.length; i++)
    if (frames[i - 1]!.still && frames[i]!.t === frames[i - 1]!.t) frames[i]!.still = true;
  return frames;
}

// the audio's clock (within 0.6% on every device seen, a speedhack never slows it) and the unscaled delta times over
// the system's clock while the song played, NaN when that one stood still
const LONG = 500_000; // a pause or the app in the background may stop the audio's
export function drift(frames: ReplayFrame[], clocks: ReplayClocks[]) {
  let mono = 0;
  let dsp = 0;
  let real = 0;
  let udt = 0;
  for (let i = started(frames); i < clocks.length; i++) {
    if (frames[i]!.still || frames[i - 1]!.still) continue;
    const gap = clocks[i]!.mono - clocks[i - 1]!.mono;
    // a long frame's delta time comes on the next one: cut the same, they add up the same
    real += Math.min(gap, LONG);
    udt += Math.min(clocks[i]!.udt * 1e6, LONG);
    if (gap <= 0 || gap > LONG) continue;
    mono += gap;
    dsp += clocks[i]!.dsp - clocks[i - 1]!.dsp;
  }
  return [dsp / mono, udt / real];
}

// the share of frames whose system clock moved exactly their delta time: at most 1.1% on every device seen, all of
// them in a replay whose clocks were rebuilt from its frames, as a public replay's are
export function rebuilt(clocks: ReplayClocks[]) {
  let exact = 0;
  for (let i = 1; i < clocks.length; i++)
    if (clocks[i]!.mono - clocks[i - 1]!.mono === Math.round(clocks[i]!.udt * 1e6)) exact++;
  return exact / Math.max(1, clocks.length - 1);
}

// the share of frames whose delta time isn't the unscaled one times the time scale, as Unity makes it: at most 2% on
// every device seen (hitches), most of them for a cheat hooking Time.deltaTime alone
export function hooked(frames: ReplayFrame[], clocks: ReplayClocks[]) {
  let off = 0;
  let seen = 0;
  for (let i = 2; i < frames.length; i++) {
    const { dt, still } = frames[i]!;
    if (still || dt > 0.1) continue;
    seen++;
    if (!(Math.abs(dt - clocks[i]!.udt * clocks[i]!.scale) <= dt * 1e-3)) off++;
  }
  return off / Math.max(1, seen);
}

// a pause is the gap before the still frames of the countdown resuming it
export function pausesOf(frames: ReplayFrame[], clocks: ReplayClocks[]) {
  const pauses: number[] = [];
  let paused = 0;
  for (let i = 1; i < frames.length; i++) {
    if (!frames[i]!.still || frames[i - 1]!.still) continue;
    pauses.push(frames[i]!.t);
    paused += (clocks[i]!.mono - clocks[i - 1]!.mono) / 1e6;
  }
  return { pauses, paused };
}

// all of the above for the admins, NaN (null once in JSON) where a clock stood still. `fps` is the median frame's
export function measured(frames: ReplayFrame[], clocks: ReplayClocks[], mods: number) {
  const rate = rateOf(mods);
  const [audio, delta] = drift(frames, clocks);
  const lengths = clocks.map(({ udt }) => udt).sort((a, b) => a - b);
  return {
    fps: 1 / lengths[lengths.length >> 1]!,
    speed: pace(frames) / rate,
    late: behind(frames, rate),
    audio,
    delta,
    rebuilt: rebuilt(clocks),
    hooked: hooked(frames, clocks),
    scaled: clocks.filter(({ scale }) => scale !== 1).length,
    unfocused: clocks.filter(({ focus }) => !focus).length,
  };
}
