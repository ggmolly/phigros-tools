import { META, mirrorOf, type Project, STAGE } from "../coo";
import { database } from "../store";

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

// not even a tempo: projects from elsewhere are built on it
export const emptyProject = (id: string): Project => ({
  v: 1,
  ...STAGE,
  id,
  meta: META,
  offset: 0,
  bpm: [],
  lines: [],
  effects: [],
  videos: [],
  vars: [],
  files: [],
});

const lockName = (id: string) => `editor/${id}`;

/** resolves once no other tab has the project open, and keeps it from them until `signal` aborts */
export async function holdProject(id: string, signal: AbortSignal): Promise<void> {
  // only secure origins have locks
  if (!navigator.locks) return;
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  const held = () => {
    resolve();
    // a page's first lock may still be granted after its abort, in Chrome
    if (signal.aborted) return;
    return new Promise((release) => signal.addEventListener("abort", release));
  };
  navigator.locks.request(lockName(id), { signal }, held).catch(reject);
  return promise;
}

/** whether a tab has the project open */
export async function isHeld(id: string) {
  const locks = await navigator.locks?.query();
  return !!locks?.held?.some((lock) => lock.name === lockName(id));
}

const fileKey = (id: string, name: string) => `${id}/${name}`;
/** where a file of the project's `files` is stored, next to its `audio` and `cover` */
export const FILE = (name: string) => `file/${name}`;

export async function listProjects(): Promise<ProjectRow[]> {
  const rows = await transaction<ProjectRow[]>("projects", "readonly", (rows) => rows.getAll());
  return rows.sort((a, b) => b.edited - a.edited);
}

// a stored project may be of version 1 or a mirror, coo gives it every list
export async function loadProject(id: string): Promise<Project | undefined> {
  const doc = await transaction<Project | undefined>("docs", "readonly", (docs) => docs.get(id));
  return doc && mirrorOf(doc);
}

export async function loadRow(id: string): Promise<ProjectRow | undefined> {
  return transaction<ProjectRow | undefined>("projects", "readonly", (rows) => rows.get(id));
}

// given sync marks and edit time are written with the row, at once: nothing answers a page being closed. else the
// row's own marks (0 and dirty for a new one) and now
export async function saveProject(
  doc: Project,
  marks?: Pick<ProjectRow, "n" | "dirty"> & { edited?: number },
): Promise<void> {
  const notes = doc.lines.reduce((total, line) => total + line.notes.length, 0);
  await transaction(["projects", "docs"], "readwrite", (rows, docs) => {
    docs.put(doc);
    const put = ({ n, dirty }: Pick<ProjectRow, "n" | "dirty"> = { n: 0, dirty: true }) => {
      rows.put({
        id: doc.id,
        title: doc.meta.title,
        level: doc.meta.level,
        difficulty: doc.meta.difficulty,
        edited: marks?.edited || Date.now(),
        notes,
        n,
        dirty,
      });
      rows.transaction.commit();
    };
    if (marks) put(marks);
    else {
      const get = rows.get(doc.id);
      get.onsuccess = () => put(get.result);
    }
    return undefined;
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
