import { type Chart, countUpTo } from "./chart";

// a small step forward means time passed, a bigger one is a seek
export const stepped = (prev: number, t: number) => t > prev && t - prev < 0.25;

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

// how far a video may drift from the clock before it's sought, in seconds: a seek takes a while, as it decodes from
// the last keyframe (the site keeps one every half second)
const DRIFT = 0.25;

// keeps a video at `at` seconds of itself while the clock runs at `rate`, still while it doesn't or the video is out
export function follow(video: HTMLVideoElement, at: number, playing: boolean, rate: number) {
  const within = at >= 0 && at < video.duration;
  if (playing && within) {
    if (video.playbackRate !== rate) video.playbackRate = rate;
    if (video.paused) video.play().catch(() => undefined);
  } else if (!video.paused) video.pause();
  if (within && !video.seeking && Math.abs(video.currentTime - at) > DRIFT) video.currentTime = at;
}

// follows the music while it plays. with no music, or when the browser refuses to play it until a click, time
// runs on a wall clock at `rate`
export class Clock {
  lead = 0;
  playing = false;
  rate = 1;
  onduration?: () => void;
  onend?: () => void;
  private audio?: HTMLAudioElement;
  private refused = false;
  private level = 1;
  private base = 0;
  private wall = 0;

  constructor(private keepPitch = true) {}

  get duration() {
    return this.audio?.duration || 0;
  }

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

  /** false when the browser waits for a click to play the music */
  async play() {
    this.base = this.now();
    this.wall = performance.now();
    // time ran on the wall clock while the music was refused: the music picks up from there
    if (this.audio && this.refused) this.audio.currentTime = Math.max(0, this.base + this.lead);
    this.playing = true;
    if (!this.audio) return true;
    try {
      await this.audio.play();
      this.refused = false;
      return true;
    } catch (error) {
      this.refused = true;
      return (error as Error).name !== "NotAllowedError";
    }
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
