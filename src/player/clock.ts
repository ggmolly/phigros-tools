import { type Chart, countUpTo } from "./chart";

/** time moved forward by less than a jump: it passed, it wasn't a seek */
export const stepped = (prev: number, t: number) => t > prev && t - prev < 0.25;

/** Calls `each` for the hits passed since the last frame (prev, t], unless that jump was a seek. */
export function passed(
  hits: Chart["hits"],
  prev: number,
  t: number,
  each: (hit: Chart["hits"][number]) => void,
) {
  if (!stepped(prev, t)) return;
  for (let i = countUpTo(hits, prev, (hit) => hit.sec); i < hits.length && hits[i]!.sec <= t; i++)
    each(hits[i]!);
}

/**
 * The song's time in seconds: the music's own while it plays. With no music, or when the browser refused it until the
 * page is clicked, time runs on a wall clock at `rate` (play() brings the music back).
 */
export class Clock {
  /** seconds into the music where time 0 falls */
  lead = 0;
  playing = false;
  rate = 1;
  /** called when the music's length is known, and when it ends */
  onduration?: () => void;
  onend?: () => void;
  private audio?: HTMLAudioElement;
  private refused = false;
  private level = 1;
  private base = 0;
  private wall = 0;

  /** `keepPitch` false lets the pitch follow the rate (Half Time, Nightcore) */
  constructor(private keepPitch = true) {}

  get duration() {
    return this.audio?.duration || 0;
  }

  /** true when time doesn't follow music */
  get silent() {
    return !this.audio || this.refused;
  }

  /** Plays `src`, or no music at all. */
  load(src?: string) {
    this.pause();
    this.refused = false;
    this.audio = undefined;
    if (!src) return;
    const song = new Audio(src);
    song.volume = this.level;
    song.defaultPlaybackRate = song.playbackRate = this.rate;
    song.preservesPitch = this.keepPitch;
    song.onloadedmetadata = () => this.onduration?.();
    song.onended = () => this.onend?.();
    this.audio = song;
  }

  now() {
    const song = this.refused ? undefined : this.audio;
    if (song) return song.currentTime - this.lead;
    return this.playing
      ? this.base + ((performance.now() - this.wall) / 1000) * this.rate
      : this.base;
  }

  seek(t: number) {
    this.base = t;
    this.wall = performance.now();
    if (this.audio) this.audio.currentTime = Math.max(0, t + this.lead);
  }

  /** Resolves to whether the music plays: the browser refuses it until the page was clicked. */
  async play() {
    this.base = this.now();
    this.wall = performance.now();
    // time ran on the wall clock while the music was refused: the music picks up from there
    if (this.audio && this.refused) this.audio.currentTime = Math.max(0, this.base + this.lead);
    this.playing = true;
    if (!this.audio) return false;
    try {
      await this.audio.play();
      this.refused = false;
    } catch {
      this.refused = true;
    }
    return !this.refused;
  }

  pause() {
    if (this.playing) this.base = this.now();
    this.playing = false;
    this.audio?.pause();
  }

  setRate(rate: number) {
    this.base = this.now();
    this.wall = performance.now();
    this.rate = rate;
    if (this.audio) this.audio.playbackRate = rate;
  }

  setVolume(volume: number) {
    this.level = volume;
    if (this.audio) this.audio.volume = volume;
  }
}
