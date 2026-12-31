import type { Signer } from "./phigrospp";

export interface Credential {
  playerId: string;
  signer?: Signer;
}

// opened on first use and kept open: a page being closed can still start a transaction, not open a database. the
// returned function runs `run` in one over the named stores and resolves once it's committed, with its request
export function database(
  name: string,
  version: number,
  stores: Record<string, IDBObjectStoreParameters>,
) {
  let opened: Promise<IDBDatabase> | undefined;
  const forget = () => {
    opened = undefined;
  };

  function open(): Promise<IDBDatabase> {
    const { promise, resolve, reject } = Promise.withResolvers<IDBDatabase>();
    const request = indexedDB.open(name, version);
    request.onupgradeneeded = () => {
      const db = request.result;
      // drops the stores of older versions and their data
      for (const store of [...db.objectStoreNames])
        if (!(store in stores)) db.deleteObjectStore(store);
      for (const [store, options] of Object.entries(stores))
        if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, options);
    };
    request.onsuccess = () => {
      const db = request.result;
      // another tab brings a newer version, or the browser lost the database
      db.onversionchange = () => {
        db.close();
        forget();
      };
      db.onclose = forget;
      resolve(db);
    };
    request.onerror = () => {
      forget();
      reject(request.error);
    };
    return promise;
  }

  return async function transaction<T>(
    names: string | string[],
    mode: IDBTransactionMode,
    run: (...stores: IDBObjectStore[]) => IDBRequest<T> | undefined,
  ): Promise<T> {
    opened ??= open();
    const db = await opened;
    const { promise, resolve, reject } = Promise.withResolvers<T>();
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
    return promise;
  };
}

const CREDENTIALS = "credentials";

// version 3 dropped the saves version 2 kept of each player
const transaction = database("phigros-web-save", 3, { [CREDENTIALS]: { keyPath: "playerId" } });

export async function listCredentials(): Promise<Credential[]> {
  return transaction<Credential[]>(CREDENTIALS, "readonly", (store) => store.getAll());
}

// a browser is signed in to one account: the last
export async function saveCredential(credential: Credential): Promise<void> {
  await transaction(CREDENTIALS, "readwrite", (store) => {
    store.clear();
    return store.put(credential);
  });
}

export async function clearCredentials(): Promise<void> {
  await transaction(CREDENTIALS, "readwrite", (store) => store.clear());
}
