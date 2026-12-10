import { random } from "../modifiers";
import type { NoteType } from "./chart";

const SOUNDS = { 1: "hit-tap", 2: "hit-drag", 3: "hit-tap", 4: "hit-flick" } as const;
// the game's sounds a note may take instead of its own kind's
const KINDS: Partial<Record<string, NoteType>> = { tap: 1, drag: 2, flick: 4 };
const SHARE = 0.65; // here i took 65% (of the music's volume) because we can still here it and i didn't wanted to add a volume control for it

// Opus is ~10× smaller and starts on the exact sample (MP3 has an encoder delay), Safari before 18.4 gets the WAVs
const FORMAT =
  typeof Audio !== "undefined" && new Audio().canPlayType('audio/ogg; codecs="opus"')
    ? "opus"
    : "wav";

// Nightcore's drums as Phigros++ makes them (mod/mods/modifiers.lua): length and sample at t seconds, the hat and
// clap are white noise through a high-pass (h)
const DRUM_RATE = 44100;
const DRUMS: Record<string, [number, number, (t: number, h: number) => number]> = {
  kick: [
    0.25,
    0,
    (t) =>
      0.9 *
      Math.sin(2 * Math.PI * (45 * t + 3.6 * (1 - Math.exp(-t / 0.03)))) *
      Math.exp(-t / 0.07),
  ],
  hat: [0.05, 1, (t, h) => 0.3 * h * Math.exp(-t / 0.01)],
  clap: [
    0.2,
    2,
    (t, h) =>
      0.5 * h * (t < 0.022 ? Math.exp(-(t % 0.011) / 0.004) : Math.exp(-(t - 0.022) / 0.045)),
  ],
};
const BEAT = ["kick", "hat", "clap", "hat"] as const; // a half beat each

export class HitSounds {
  enabled = true;
  private volume = 1;
  private audio?: {
    ctx: AudioContext;
    gain: GainNode;
    buffers: Map<string, AudioBuffer>;
    own: Map<string, AudioBuffer>;
  };
  private ahead = new Set<AudioBufferSourceNode>();
  // the chart's own sounds, by the name it gives each
  private files: Record<string, string> = {};

  start() {
    if (this.audio) return void this.audio.ctx.resume();
    const ctx = new AudioContext();
    const gain = ctx.createGain();
    gain.gain.value = SHARE * this.volume;
    gain.connect(ctx.destination);
    this.audio = { ctx, gain, buffers: new Map(), own: new Map() };
    for (const name of new Set(Object.values(SOUNDS)))
      this.load(`/player/${name}.${FORMAT}`, this.audio.buffers, name);
    this.use(this.files);
  }

  use(files: Record<string, string>) {
    this.files = files;
    if (this.audio)
      for (const [name, url] of Object.entries(files)) this.load(url, this.audio.own, name);
  }

  // one that can't be had is left out
  private load(url: string, into: Map<string, AudioBuffer>, name: string) {
    const { ctx } = this.audio!;
    fetch(url)
      .then((res) => res.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => into.set(name, buffer))
      .catch(() => undefined);
  }

  setVolume(volume: number) {
    this.volume = volume;
    if (this.audio) this.audio.gain.gain.value = SHARE * volume;
  }

  close() {
    void this.audio?.ctx.close();
    this.audio = undefined;
  }

  // a note's own `sound` is one of the game's or a file of the chart, which sounds as its kind until loaded
  play(type: NoteType, delay = 0, sound?: string) {
    if (!this.enabled || !this.audio) return;
    const own = sound && this.audio.own.get(sound);
    this.emit(own || this.audio.buffers.get(SOUNDS[(sound && KINDS[sound]) || type]), delay);
  }

  // plays even when hit sounds are off
  drum(index: number, delay = 0) {
    if (!this.audio) return;
    const name = BEAT[index % 4]!;
    if (!this.audio.buffers.has(name)) {
      const [seconds, seed, sample] = DRUMS[name]!;
      const buffer = this.audio.ctx.createBuffer(1, seconds * DRUM_RATE, DRUM_RATE);
      const noise = random(seed);
      let last = 0;
      buffer.getChannelData(0).forEach((_, i, samples) => {
        const white = noise() / 2 ** 31 - 1;
        samples[i] = sample(i / DRUM_RATE, (white - last) / 2);
        last = white;
      });
      this.audio.buffers.set(name, buffer);
    }
    this.emit(this.audio.buffers.get(name), delay);
  }

  stop() {
    for (const source of this.ahead) source.stop();
    this.ahead.clear();
  }

  private emit(buffer?: AudioBuffer, delay = 0) {
    if (!this.audio || !buffer) return;
    const source = this.audio.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.audio.gain);
    source.start(this.audio.ctx.currentTime + delay);
    if (!delay) return;
    this.ahead.add(source);
    source.onended = () => this.ahead.delete(source);
  }
}
