import { useEffect, useState } from "react";
import {
  apply,
  CHILDREN,
  type File as Entry,
  type Line,
  META,
  newId,
  type Op,
  type Project,
  putFile,
} from "../../coo";
import { loadSong, songHash } from "../../editor/audio";
import { type Opened, openFile, titleOf } from "../../editor/export";
import { mimeOf } from "../../editor/pez";
import {
  emptyProject,
  FILE,
  loadFile,
  type ProjectFile,
  saveFile,
  saveProject,
} from "../../editor/projects";
import type { FileKind, Files } from "../../fancharts";

/** what a file input takes as a song */
export const AUDIO = "audio/*,.ogg,.webm,.mp3,.m4a,.wav,.flac";
// a browser may call an audio-only webm or ogg a video
const SONG = /^audio\/|^video\/(webm|ogg)$/;

/** a project with one line at 120 BPM */
export const blank = (title = ""): Project => ({
  ...emptyProject(newId()),
  meta: { ...META, title },
  bpm: [{ id: newId(), beat: 0, bpm: 120 }],
  lines: [{ id: newId(), z: 0, ...Object.fromEntries(CHILDREN.map((c) => [c, []])) } as Line],
});

export async function duplicate(doc: Project, title: string) {
  const copy = { ...doc, id: newId(), meta: { ...doc.meta, title } };
  await saveProject(copy);
  for (const name of ["audio", "cover", ...doc.files.map((f) => FILE(f.id))]) {
    const file = await loadFile(doc.id, name);
    if (file) await saveFile(copy.id, name, file);
  }
}

export async function storeAudio(id: string, file: Blob) {
  const song = await loadSong(file);
  if (typeof song !== "string") await saveFile(id, "audio", song);
  return song;
}

export async function storeCover(id: string, file: Blob) {
  const bitmap = await createImageBitmap(file).catch(() => undefined);
  if (!bitmap) return "decode";
  bitmap.close();
  const bytes = new Uint8Array(await file.arrayBuffer());
  await saveFile(id, "cover", { bytes, type: file.type });
  return { bytes, type: file.type, hash: await songHash(bytes) };
}

/** a file of the project stored under its name, and the ops naming it in the document */
export async function storeFile(
  doc: Project,
  name: string,
  bytes: Uint8Array,
  type = mimeOf(name),
) {
  const file: ProjectFile = {
    bytes,
    type,
    size: bytes.length,
    hash: await songHash(bytes as Uint8Array<ArrayBuffer>),
  };
  await saveFile(doc.id, FILE(name), file);
  return putFile(doc, name, file.hash!, bytes.length, type);
}

/** a file as a new project: a song starts an empty one, a chart or a project is opened */
export async function saveOpened(file: File) {
  const opened: Opened | "unknown" = SONG.test(file.type || mimeOf(file.name))
    ? { doc: blank(titleOf(file.name)), audio: file, files: [] }
    : await openFile(file);
  if (opened === "unknown") return opened;
  let { doc } = opened;
  const song = opened.audio && (await storeAudio(doc.id, opened.audio));
  // a song alone that can't be stored makes no project
  if (typeof song === "string" && opened.audio === file) return song;
  const ops: Op[] = [];
  if (song && typeof song !== "string")
    ops.push({
      op: "set",
      id: "meta",
      k: "audio",
      v: { hash: song.hash, size: song.size, type: song.type },
    });
  const cover = opened.cover && (await storeCover(doc.id, opened.cover));
  if (cover && cover !== "decode") ops.push({ op: "set", id: "meta", k: "cover", v: cover.hash });
  doc = apply(doc, ops).doc;
  for (const { name, bytes, type } of opened.files)
    doc = apply(doc, await storeFile(doc, name, bytes, type)).doc;
  await saveProject(doc);
  return doc;
}

/** a project file's kind among those the chart player takes, by its type */
const kindOf = (mime: string): FileKind =>
  mime.startsWith("image/")
    ? "textures"
    : mime.startsWith("audio/")
      ? "sounds"
      : mime.startsWith("video/")
        ? "videos"
        : "shaders";

/** the project's files as urls by kind, made again when the list changes or `stamp` says one arrived */
export function useProjectFiles(id: string, list: Entry[], stamp: number) {
  const [files, setFiles] = useState<Files>({});
  // biome-ignore lint/correctness/useExhaustiveDependencies: `stamp` says a file arrived for an entry listed before.
  useEffect(() => {
    let live = true;
    const urls: string[] = [];
    void Promise.all(list.map(async (f) => [f, await loadFile(id, FILE(f.id))] as const)).then(
      (found) => {
        if (!live) return;
        const made: Files = {};
        for (const [f, stored] of found) {
          if (!stored) continue;
          const url = URL.createObjectURL(new Blob([stored.bytes as BlobPart], { type: f.mime }));
          urls.push(url);
          const kind = kindOf(f.mime);
          made[kind] = { ...made[kind], [f.id]: url };
        }
        setFiles(made);
      },
    );
    // the stage may still be reading them a little
    return () => {
      live = false;
      window.setTimeout(() => {
        for (const url of urls) URL.revokeObjectURL(url);
      }, 1000);
    };
  }, [id, list, stamp]);
  return files;
}
