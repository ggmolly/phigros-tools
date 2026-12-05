import type { Signer } from "./phigrospp";

/** This browser's key on a Phigros++ profile, whose id is playerId. */
export interface Credential {
  playerId: string;
  nickname?: string;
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
        // a store an older version had is dropped with what it kept
        for (const store of [...db.objectStoreNames])
          if (!(store in stores)) db.deleteObjectStore(store);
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

const CREDENTIALS = "credentials";

// version 3 dropped the saves version 2 kept of each player
const transaction = database("phigros-web-save", 3, { [CREDENTIALS]: { keyPath: "playerId" } });

export async function listCredentials(): Promise<Credential[]> {
  return transaction<Credential[]>(CREDENTIALS, "readonly", (store) => store.getAll());
}

export async function saveCredential(credential: Credential): Promise<void> {
  await transaction(CREDENTIALS, "readwrite", (store) => store.put(credential));
}

export async function deleteCredential(playerId: string): Promise<void> {
  await transaction(CREDENTIALS, "readwrite", (store) => store.delete(playerId));
}
