import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { SMALL } from "../src/mods";

// what ffmpeg reads each type as. naming it stops ffmpeg from guessing a playlist that opens other files
const FORMATS: Record<string, string> = {
  "video/mp4": "mov",
  "video/quicktime": "mov",
  "video/webm": "matroska",
  "image/gif": "gif",
  "image/png": "png_pipe",
  "image/jpeg": "jpeg_pipe",
  "image/webp": "webp_pipe",
};

// a file read as the one format named, never a url, and only allowed to read files, for 5 minutes at most
export async function ffmpeg(format: string, source: string, ...output: string[]) {
  const run = Bun.spawn(
    [
      "ffmpeg",
      "-v",
      "error",
      "-y",
      "-protocol_whitelist",
      "file",
      "-f",
      format,
      "-i",
      source,
    ].concat(output),
    { stderr: "inherit", timeout: 300_000 },
  );
  if ((await run.exited) !== 0) throw new Error(`ffmpeg couldn't read ${source} as ${format}`);
}

// a still image wider than `SMALL` also gets a copy that wide, for where it's shown small
// nothing for a type missing from FORMATS, or without ffmpeg
export async function shown(dir: string, data: Uint8Array, type: string, width: number) {
  const format = FORMATS[type];
  if (!format || !Bun.which("ffmpeg")) return undefined;
  // named after what it holds: a file that changed gets new names, which nothing has cached
  const name = createHash("sha256").update(data).digest("hex").slice(0, 12);
  const source = `${dir}/${name}.source`;
  const poster = `${dir}/${name}.jpg`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(source, data);
  const made = (...output: string[]) => ffmpeg(format, source, ...output);
  // h.264 wants even sizes
  const scale = `scale='trunc(min(${width},iw)/2)*2':-2`;
  const moving = type.startsWith("video/") || type === "image/gif";
  if (moving)
    await made(
      "-an",
      "-t",
      "12",
      "-vf",
      `${scale},fps=30`,
      "-c:v",
      "libx264",
      "-profile:v",
      "baseline",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "30",
      "-movflags",
      "+faststart",
      `${dir}/${name}.mp4`,
    );
  await made("-frames:v", "1", "-vf", scale, poster);
  // sharp can't load in the worker's single file, where its fallback hangs the process: ffprobe reads the size
  const probe = Bun.spawn(
    ["ffprobe", "-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", poster],
    { stdout: "pipe" },
  );
  const [wide, high] = (await new Response(probe.stdout).text()).trim().split(",").map(Number);
  const small = !moving && wide! > SMALL ? `${name}-${SMALL}.jpg` : undefined;
  if (small) await made("-frames:v", "1", "-vf", `scale=${SMALL}:-2`, `${dir}/${small}`);
  rmSync(source);
  return {
    poster: `${name}.jpg`,
    small,
    clip: moving ? `${name}.mp4` : undefined,
    width: wide!,
    height: high!,
  };
}
