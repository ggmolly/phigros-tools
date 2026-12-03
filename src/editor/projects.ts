import { database } from "../store";
import { META, type Project } from "./project";

export interface ProjectRow {
  id: string;
  title: string;
  level: Project["meta"]["level"];
  difficulty: number;
  edited: number;
  notes: number;
  n: number;
  dirty: boolean;
}

export interface ProjectFile {
  bytes: Uint8Array;
  type: string;
  size?: number;
  hash?: string;
  duration?: number;
  peaks?: Int8Array;
}

const transaction = database("phigros-editor", 1, {
  projects: { keyPath: "id" },
  docs: { keyPath: "id" },
  files: {},
});

/** A project with nothing in it, not even a tempo: what a project from elsewhere is built on. */
export const emptyProject = (id: string): Project => ({
  v: 1,
  id,
  meta: META,
  offset: 0,
  bpm: [],
  lines: [],
});

const fileKey = (id: string, name: string) => `${id}/${name}`;

export async function listProjects(): Promise<ProjectRow[]> {
  const rows = await transaction<ProjectRow[]>("projects", "readonly", (rows) => rows.getAll());
  return rows.sort((a, b) => b.edited - a.edited);
}

export async function loadProject(id: string): Promise<Project | undefined> {
  return transaction<Project | undefined>("docs", "readonly", (docs) => docs.get(id));
}

export async function loadRow(id: string): Promise<ProjectRow | undefined> {
  return transaction<ProjectRow | undefined>("projects", "readonly", (rows) => rows.get(id));
}

/**
 * Writes the document and its row together, with the sync marks and the time of its last edit when given, else the
 * row's own marks (a new one's 0 and dirty) and now.
 */
export async function saveProject(
  doc: Project,
  marks?: Pick<ProjectRow, "n" | "dirty"> & { edited?: number },
): Promise<void> {
  const notes = doc.lines.reduce((total, line) => total + line.notes.length, 0);
  await transaction(["projects", "docs"], "readwrite", (rows, docs) => {
    docs.put(doc);
    const get = rows.get(doc.id);
    get.onsuccess = () => {
      const existing: ProjectRow | undefined = get.result;
      rows.put({
        id: doc.id,
        title: doc.meta.title,
        level: doc.meta.level,
        difficulty: doc.meta.difficulty,
        edited: marks?.edited || Date.now(),
        notes,
        n: marks?.n ?? existing?.n ?? 0,
        dirty: marks?.dirty ?? existing?.dirty ?? true,
      });
    };
  });
}

// files of a project all start with `<id>/`, and `0` is the next char after `/`
export async function deleteProject(id: string): Promise<void> {
  const files = IDBKeyRange.bound(`${id}/`, `${id}0`, false, true);
  await transaction(["projects", "docs", "files"], "readwrite", (rows, docs, all) => {
    rows.delete(id);
    docs.delete(id);
    all.delete(files);
  });
}

export async function loadFile(id: string, name: string): Promise<ProjectFile | undefined> {
  return transaction<ProjectFile | undefined>("files", "readonly", (files) =>
    files.get(fileKey(id, name)),
  );
}

export async function saveFile(id: string, name: string, file: ProjectFile): Promise<void> {
  await transaction("files", "readwrite", (files) => files.put(file, fileKey(id, name)));
}

export async function deleteFile(id: string, name: string): Promise<void> {
  await transaction("files", "readwrite", (files) => files.delete(fileKey(id, name)));
}
