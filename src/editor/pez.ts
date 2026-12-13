// what a Phira chart package (.pez) says of itself, read in the browser and on the server (server/pez.ts)

// the keys of info.txt, which Phira reads in `Key: value` lines
const TXT: Record<string, string> = {
  Name: "name",
  Music: "music",
  Song: "music",
  Chart: "chart",
  Image: "illustration",
  Picture: "illustration",
  Level: "level",
  Illustrator: "illustrator",
  Artist: "composer",
  Composer: "composer",
  Musician: "composer",
  Charter: "charter",
  Designer: "charter",
  AspectRatio: "aspectRatio",
  BackgroundDim: "backgroundDim",
};

/** info.txt's keys as info.yml names them */
export function readInfoTxt(text: string): Record<string, string> {
  const info: Record<string, string> = {};
  for (const line of text.split(/[\r\n]+/)) {
    const at = line.indexOf(": ");
    const key = at < 0 ? undefined : TXT[line.slice(0, at).trim()];
    if (key) info[key] = line.slice(at + 2);
  }
  return info;
}

/** the top keys of an info.yml as Phira writes it: `key: value` lines, at times one json object */
export function readInfoYml(text: string): Record<string, unknown> {
  if (text.trimStart().startsWith("{")) return JSON.parse(text);
  const info: Record<string, unknown> = {};
  for (const line of text.split(/\r?\n/)) {
    const [, key, raw = ""] = /^(\w+):\s*(.*?)\s*$/.exec(line) ?? [];
    if (!key) continue;
    info[key] = raw.startsWith('"')
      ? JSON.parse(raw)
      : raw.startsWith("'")
        ? raw.slice(1, -1).replaceAll("''", "'")
        : raw === "true" || raw === "false"
          ? raw === "true"
          : raw !== "" && Number.isFinite(Number(raw))
            ? Number(raw)
            : raw;
  }
  return info;
}

const MIMES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  ogg: "audio/ogg",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  flac: "audio/flac",
  m4a: "audio/mp4",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  glsl: "text/plain",
  frag: "text/plain",
  txt: "text/plain",
};

/** a file's type by its extension */
export const mimeOf = (name: string) =>
  MIMES[name.slice(name.lastIndexOf(".") + 1).toLowerCase()] ?? "application/octet-stream";
