import type { SaveDocumentV1 } from "./document";
import type { Signer } from "./phigrospp";
import type { SaveArchive } from "./save";

export interface SnapshotV1 {
  schemaVersion: 1;
  id: string;
  capturedAt: string;
  catalogRevision: string;
  document: SaveDocumentV1;
  rawZip?: Uint8Array;
  playerId?: string; // v1 snapshots have no known owner
}

/** A remembered player: a TapTap session token, or this browser's key on a Phigros++ profile (playerId is its id). */
export interface Credential {
  playerId: string;
  nickname?: string;
  token?: string;
  signer?: Signer;
}

/**
 * An IndexedDB database with its stores, made on its first use: the returned function runs `run` in one transaction
 * over the named stores (handed in that order) and resolves once it's committed, with the request `run` returned.
 */
export function database(
  name: string,
  version: number,
  stores: Record<string, IDBObjectStoreParameters>,
) {
  function open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name, version);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const [store, options] of Object.entries(stores))
          if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, options);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  return async function transaction<T>(
    names: string | string[],
    mode: IDBTransactionMode,
    run: (...stores: IDBObjectStore[]) => IDBRequest<T> | undefined,
  ): Promise<T> {
    const db = await open();
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction(names, mode);
        const request = run(...[names].flat().map((store) => tx.objectStore(store)));
        let result: T;
        if (request)
          request.onsuccess = () => {
            result = request.result;
          };
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  };
}

const STORE = "snapshots";
const CREDENTIALS = "credentials";

const transaction = database("phigros-web-save", 2, {
  [STORE]: { keyPath: "id" },
  [CREDENTIALS]: { keyPath: "playerId" },
});

export async function makeSnapshot(
  document: SaveDocumentV1,
  archive: SaveArchive | undefined,
  catalogRevision: string,
  playerId: string,
): Promise<SnapshotV1> {
  // Ignore source metadata, which changes on every import even for identical save contents.
  const content = JSON.stringify({ ...document, source: undefined });
  const fingerprint =
    archive?.fingerprint ??
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(content)),
    ).toHex();
  return {
    schemaVersion: 1,
    id: `${playerId}:${fingerprint}`,
    capturedAt: new Date().toISOString(),
    catalogRevision,
    playerId,
    document,
    ...(archive ? { rawZip: archive.rawZip } : {}),
  };
}

export async function saveSnapshot(snapshot: SnapshotV1): Promise<boolean> {
  const existing = await transaction<SnapshotV1 | undefined>(STORE, "readonly", (store) =>
    store.get(snapshot.id),
  );
  if (existing) return false;
  await transaction(STORE, "readwrite", (store) => store.add(snapshot));
  return true;
}

export async function listSnapshots(): Promise<SnapshotV1[]> {
  const snapshots = await transaction<SnapshotV1[]>(STORE, "readonly", (store) => store.getAll());
  return snapshots.sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
}

export async function listCredentials(): Promise<Credential[]> {
  return transaction<Credential[]>(CREDENTIALS, "readonly", (store) => store.getAll());
}

export async function saveCredential(credential: Credential): Promise<void> {
  await transaction(CREDENTIALS, "readwrite", (store) => store.put(credential));
}

export async function deleteCredential(playerId: string): Promise<void> {
  await transaction(CREDENTIALS, "readwrite", (store) => store.delete(playerId));
}
