import { strFromU8, strToU8, unzipSync, type Zippable, zipSync } from "fflate";
import { decodePhc, encodePhc } from "../player/phc";
import { bake } from "./bake";
import { importChart } from "./import";
import { type Meta, newId, type Project } from "./project";
import type { ProjectFile } from "./projects";

type Stored = Pick<ProjectFile, "bytes" | "type">;
export type Opened = { doc: Project; audio?: Blob; cover?: Blob };

const LEVELS: Meta["level"][] = ["EZ", "HD", "IN", "AT", "SP"];
/** the MIME subtypes whose file extension is another word */
const SUBTYPE: Record<string, string> = { mp3: "mpeg", m4a: "mp4" };
const COVER = 2048;
const BLUR = 512;
// the blurred cover is the cover shrunk to this width, then stretched back
const BLUR_FROM = 32;

const base = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** the official chart (format 3) of a project as a `.phc` file */
export const exportPhc = (doc: Project) => encodePhc(bake(doc));

/**
 * One song folder as a zip, the files the game and `scripts/publish-charts.ts` read: `music.<ext>`, `cover.jpg`,
 * `blur.jpg`, `<LEVEL>.phc` and `song.json`, plus `project.json`, the document itself. Pure, `covers` makes the images.
 */
export function exportZip(
  doc: Project,
  files: { audio?: Stored; cover?: Uint8Array; blur?: Uint8Array },
) {
  const { meta } = doc;
  const subtype = (files.audio?.type ?? "").split(/[;/]/)[1] ?? "";
  const ext =
    Object.keys(SUBTYPE).find((e) => SUBTYPE[e] === subtype) ?? subtype.replace(/^x-/, "");
  const music = files.audio && `music.${ext || "bin"}`;
  const song = {
    title: meta.title,
    artist: meta.composer,
    illustrator: meta.illustrator,
    ...(music && music !== "music.webm" && { music }),
    levels: { [meta.level]: { difficulty: meta.difficulty, charter: meta.charter } },
  };
  // music and images are compressed already
  const stored = { level: 0 } as const;
  const zip: Zippable = {
    [`${meta.level}.phc`]: exportPhc(doc),
    "project.json": strToU8(JSON.stringify(doc)),
    "song.json": strToU8(JSON.stringify(song, null, 2)),
  };
  if (music) zip[music] = [files.audio!.bytes, stored];
  if (files.cover) zip["cover.jpg"] = [files.cover, stored];
  if (files.blur) zip["blur.jpg"] = [files.blur, stored];
  return zipSync(zip);
}

const chart = (raw: ReturnType<typeof decodePhc>, meta: Partial<Meta>) => {
  if (raw.formatVersion !== 1 && raw.formatVersion !== 3) throw new Error("format");
  return importChart(raw, meta);
};

function openZip(bytes: Uint8Array): Opened {
  const files = unzipSync(bytes);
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
  if (saved) {
    if (saved.v !== 1 || !Array.isArray(saved.lines) || !Array.isArray(saved.bpm) || !saved.meta)
      throw new Error("project");
    doc = { ...saved, id: newId() };
  } else {
    const song = json("song.json");
    const level = LEVELS.find((l) => song?.levels?.[l] && find((n) => n === `${l}.phc`));
    if (!level) throw new Error("song");
    const { difficulty, charter } = song.levels[level];
    doc = chart(decodePhc(find((n) => n === `${level}.phc`)!), {
      title: song.title,
      composer: song.artist,
      illustrator: song.illustrator,
      charter,
      level,
      difficulty,
    });
  }
  const opened: Opened = { doc };
  const music = Object.keys(files).find((p) => /^music\.\w+$/.test(base(p)));
  if (music) {
    const ext = base(music).slice(6);
    opened.audio = new Blob([files[music]!], { type: `audio/${SUBTYPE[ext] ?? ext}` });
  }
  const cover = find((n) => n === "cover.jpg");
  if (cover) opened.cover = new Blob([cover], { type: "image/jpeg" });
  return opened;
}

/**
 * What a file opens as: a `.phc`, an official chart (format 1 or 3) or a zip `exportZip` made, `project.json` first.
 * It is a new project each time, with the file's name as its title unless the zip says it. Anything else is "unknown".
 */
export async function openFile(file: File): Promise<Opened | "unknown"> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    // "PK" starts a zip, "{" a json chart
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) return openZip(bytes);
    const raw = bytes[0] === 0x7b ? JSON.parse(strFromU8(bytes)) : decodePhc(bytes);
    return { doc: chart(raw, { title: file.name.replace(/\.[^.]*$/, "") }) };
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

/** Browser only. `cover.jpg` (at most 2048 wide) and `blur.jpg` (512 wide) of an image, the way the publisher makes them. */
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

/** Browser only. Saves bytes as a file the user picks the place of. */
export function download(bytes: Uint8Array, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url));
}
