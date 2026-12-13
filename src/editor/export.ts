import { strFromU8, strToU8, type Unzipped, unzipSync, type Zippable, zipSync } from "fflate";
import {
  exportPez,
  exportPhc,
  importChart,
  LEVELS,
  mirrorOf,
  newId,
  openPez,
  type Project,
} from "../coo";
import { mimeOf, readInfoTxt, readInfoYml } from "./pez";
import type { ProjectFile } from "./projects";

type Stored = Pick<ProjectFile, "bytes" | "type">;
/** a project opened from a file, with what goes in its store: the song, the cover and the files its lines name */
export type Opened = {
  doc: Project;
  audio?: Blob;
  cover?: Blob;
  files: { name: string; bytes: Uint8Array }[];
};

/** the MIME subtypes whose file extension is another word */
const SUBTYPE: Record<string, string> = { mp3: "mpeg", m4a: "mp4", jpg: "jpeg" };
const COVER = 2048;
const BLUR = 512;
// the blurred cover is the cover shrunk to this width, then stretched back
const BLUR_FROM = 32;

const base = (path: string) => path.slice(path.lastIndexOf("/") + 1);
// music and images are compressed already
const STORED = { level: 0 } as const;

/** a file's extension by its MIME type */
function extOf(type: string) {
  const subtype = type.split(/[;/]/)[1] ?? "";
  return Object.keys(SUBTYPE).find((e) => SUBTYPE[e] === subtype) ?? subtype.replace(/^x-/, "");
}

// the files the game and `scripts/publish-charts.ts` read, plus `project.json`, the document itself
// pure: `covers` makes the images
export function exportZip(
  doc: Project,
  files: { audio?: Stored; cover?: Uint8Array; blur?: Uint8Array },
) {
  const { meta } = doc;
  const music = files.audio && `music.${extOf(files.audio.type) || "bin"}`;
  const song = {
    title: meta.title,
    artist: meta.composer,
    illustrator: meta.illustrator,
    ...(music && music !== "music.webm" && { music }),
    levels: { [meta.level]: { difficulty: meta.difficulty, charter: meta.charter } },
  };
  const zip: Zippable = {
    [`${meta.level}.phc`]: exportPhc(doc),
    "project.json": strToU8(JSON.stringify(doc)),
    "song.json": strToU8(JSON.stringify(song, null, 2)),
  };
  if (music) zip[music] = [files.audio!.bytes, STORED];
  if (files.cover) zip["cover.jpg"] = [files.cover, STORED];
  if (files.blur) zip["blur.jpg"] = [files.blur, STORED];
  return zipSync(zip);
}

/** the project as Phira opens it: its chart, info.yml and extra.json, the song, the picture and its files */
export function exportPezZip(
  doc: Project,
  files: { audio?: Stored; cover?: Stored; own: Map<string, Uint8Array> },
) {
  const song = files.audio ? `song.${extOf(files.audio.type) || "bin"}` : "";
  const picture = files.cover ? `picture.${extOf(files.cover.type) || "bin"}` : "";
  const made = exportPez(doc, song, picture);
  const zip: Zippable = { "chart.json": strToU8(made.chart), "info.yml": strToU8(made.info) };
  if (made.extra) zip["extra.json"] = strToU8(made.extra);
  if (files.audio) zip[song] = [files.audio.bytes, STORED];
  if (files.cover) zip[picture] = [files.cover.bytes, STORED];
  for (const [name, bytes] of files.own) zip[name] = [bytes, STORED];
  return zipSync(zip);
}

/** a project saved as JSON, its lists filled by coo, as a new project */
function savedProject(saved: Project) {
  if (!Array.isArray(saved.lines) || !Array.isArray(saved.bpm) || !saved.meta)
    throw new Error("project");
  return mirrorOf({ ...saved, id: newId() });
}

// a .pez: the manifest names the chart, the song and the picture, every other file is the chart's own
function openPezZip(files: Unzipped): Opened {
  const yml = files["info.yml"];
  const info = yml ? readInfoYml(strFromU8(yml)) : readInfoTxt(strFromU8(files["info.txt"]!));
  const named = (key: string) => (typeof info[key] === "string" ? (info[key] as string) : "");
  const used = new Set(["info.yml", "info.txt", "extra.json", named("chart")]);
  const chart = files[named("chart")];
  if (!chart) throw new Error("chart");
  const extra = files["extra.json"];
  const opened: Opened = {
    doc: openPez(strFromU8(chart), info, extra && strFromU8(extra)),
    files: [],
  };
  for (const [key, into] of [
    ["music", "audio"],
    ["illustration", "cover"],
  ] as const) {
    const bytes = files[named(key)];
    if (!bytes) continue;
    used.add(named(key));
    opened[into] = new Blob([bytes as BlobPart], { type: mimeOf(named(key)) });
  }
  for (const [name, bytes] of Object.entries(files))
    if (!used.has(name) && !name.endsWith("/")) opened.files.push({ name, bytes });
  return opened;
}

function openZip(bytes: Uint8Array): Opened {
  const files = unzipSync(bytes);
  if (files["info.yml"] || files["info.txt"]) return openPezZip(files);
  const find = (match: (name: string) => boolean) => {
    const path = Object.keys(files).find((p) => match(base(p)));
    return path === undefined ? undefined : files[path];
  };
  const json = (name: string) => {
    const file = find((n) => n === name);
    return file && JSON.parse(strFromU8(file));
  };
  const saved = json("project.json");
  let doc: Project;
  if (saved) doc = savedProject(saved);
  else {
    const song = json("song.json");
    const level = LEVELS.find((l) => song?.levels?.[l] && find((n) => n === `${l}.phc`));
    if (!level) throw new Error("song");
    const { difficulty, charter } = song.levels[level];
    doc = importChart(find((n) => n === `${level}.phc`)!, {
      title: song.title,
      composer: song.artist,
      illustrator: song.illustrator,
      charter,
      level,
      difficulty,
    });
  }
  const opened: Opened = { doc, files: [] };
  const music = Object.keys(files).find((p) => /^music\.\w+$/.test(base(p)));
  if (music) opened.audio = new Blob([files[music]!], { type: mimeOf(music) });
  const cover = find((n) => n === "cover.jpg");
  if (cover) opened.cover = new Blob([cover], { type: "image/jpeg" });
  return opened;
}

/** a json file: a project.json, a Re:PhiEdit chart or an official one */
function openJson(bytes: Uint8Array, title: string): Opened {
  const text = strFromU8(bytes);
  const json = JSON.parse(text);
  if (json.meta && json.lines) return { doc: savedProject(json), files: [] };
  if (json.META && json.judgeLineList) return { doc: openPez(text, { name: title }), files: [] };
  return { doc: importChart(bytes, { title }), files: [] };
}

// a `.phc`, a chart's json (official, Re:PhiEdit or a project.json), a .pez or a zip from `exportZip`, always as a
// new project titled with the file's name unless it names itself
export async function openFile(file: File): Promise<Opened | "unknown"> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const title = file.name.replace(/\.[^.]*$/, "");
  try {
    // "PK" starts a zip, "{" a json
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) return openZip(bytes);
    if (strFromU8(bytes.subarray(0, 64)).trimStart().startsWith("{")) return openJson(bytes, title);
    return { doc: importChart(bytes, { title }), files: [] };
  } catch {
    return "unknown";
  }
}

const jpeg = async (canvas: HTMLCanvasElement, quality: number) => {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
  return new Uint8Array(await blob!.arrayBuffer());
};

function scaled(from: CanvasImageSource, width: number, height: number) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(from, 0, 0, width, height);
  return canvas;
}

// browser only, makes `cover.jpg` (at most 2048 wide) and `blur.jpg` (512 wide) as the publisher does
export async function covers(image: Stored) {
  const bitmap = await createImageBitmap(new Blob([image.bytes as BlobPart], { type: image.type }));
  const size = (width: number) =>
    [width, Math.round((width * bitmap.height) / bitmap.width)] as const;
  const cover = scaled(bitmap, ...size(Math.min(COVER, bitmap.width)));
  // halving keeps every pixel in the average: Safari has no canvas filter, and one big step skips pixels
  let small = scaled(bitmap, ...size(BLUR));
  for (let w = BLUR / 2; w >= BLUR_FROM; w /= 2) small = scaled(small, ...size(w));
  const blur = scaled(small, ...size(BLUR));
  bitmap.close();
  return { cover: await jpeg(cover, 0.9), blur: await jpeg(blur, 0.8) };
}

// browser only
export function download(bytes: Uint8Array, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url));
}
