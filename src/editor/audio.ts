import { MAX_AUDIO } from "../editor-pair";

export const PEAKS_PER_SECOND = 200;

export type Song = {
  bytes: Uint8Array<ArrayBuffer>;
  /** the file's MIME type */
  type: string;
  size: number;
  /** the first 16 bytes of the file's SHA-512, in hex: the id two paired devices compare */
  hash: string;
  /** seconds */
  duration: number;
  /** min, max pairs in -127..127, over all channels mixed */
  peaks: Int8Array;
};

/** The first 16 bytes of the file's SHA-512, in hex. */
export const songHash = async (bytes: Uint8Array<ArrayBuffer>) =>
  new Uint8Array(await crypto.subtle.digest("SHA-512", bytes), 0, 16).toHex();

/** Reads a song file as it is, never re-encoded; "size" or "decode" when it is refused. */
export async function loadSong(file: Blob): Promise<Song | "size" | "decode"> {
  if (file.size > MAX_AUDIO) return "size";
  const bytes = new Uint8Array(await file.arrayBuffer());
  // decoding detaches its buffer, and resamples to 48 kHz
  const pcm = await new OfflineAudioContext(2, 1, 48000)
    .decodeAudioData(bytes.slice().buffer)
    .catch(() => undefined);
  if (!pcm) return "decode";
  return {
    bytes,
    type: file.type,
    size: bytes.length,
    hash: await songHash(bytes),
    duration: pcm.duration,
    peaks: peaksOf(pcm),
  };
}

function peaksOf(pcm: AudioBuffer) {
  const channels = Array.from({ length: pcm.numberOfChannels }, (_, c) => pcm.getChannelData(c));
  const step = pcm.sampleRate / PEAKS_PER_SECOND;
  const peaks = new Int8Array(2 * Math.ceil(pcm.length / step));
  for (let p = 0; p < peaks.length; p += 2) {
    let min = 1;
    let max = -1;
    for (let i = (p / 2) * step; i < Math.min((p / 2 + 1) * step, pcm.length); i++) {
      const mix = channels.reduce((sum, channel) => sum + channel[i]!, 0) / channels.length;
      min = Math.min(min, mix);
      max = Math.max(max, mix);
    }
    peaks[p] = Math.round(Math.max(-1, min) * 127);
    peaks[p + 1] = Math.round(Math.min(1, max) * 127);
  }
  return peaks;
}
