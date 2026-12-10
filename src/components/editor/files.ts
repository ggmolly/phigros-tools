import { newId, type Project } from "../../coo";
import { loadSong, songHash } from "../../editor/audio";
import { type Opened, openFile } from "../../editor/export";
import { emptyProject, loadFile, saveFile, saveProject } from "../../editor/projects";

/** a project with one line at 120 BPM */
export const blank = (): Project => ({
  ...emptyProject(newId()),
  bpm: [{ id: newId(), beat: 0, bpm: 120 }],
  lines: [{ id: newId(), z: 0, notes: [], x: [], y: [], rotate: [], alpha: [], speed: [] }],
});

export async function duplicate(doc: Project, title: string) {
  const copy = { ...doc, id: newId(), meta: { ...doc.meta, title } };
  await saveProject(copy);
  for (const name of ["audio", "cover"]) {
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

export async function saveOpened(file: File) {
  const opened: Opened | "unknown" = await openFile(file);
  if (opened === "unknown") return opened;
  let { doc } = opened;
  const song = opened.audio && (await storeAudio(doc.id, opened.audio));
  // a new object: the imported one mirrors coo's document and is never changed
  if (song && typeof song !== "string")
    doc = {
      ...doc,
      meta: { ...doc.meta, audio: { hash: song.hash, size: song.size, type: song.type } },
    };
  const cover = opened.cover && (await storeCover(doc.id, opened.cover));
  if (cover && cover !== "decode") doc = { ...doc, meta: { ...doc.meta, cover: cover.hash } };
  await saveProject(doc);
  return doc;
}
