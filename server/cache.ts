import { LRUCache } from "lru-cache";

// answers kept in memory until the broker says what they show changed (server/live.ts, src/topics.ts). nothing is
// kept while the broker isn't heard, as a lost event would leave an answer wrong
/** A day in ms. */
export const DAY = 86_400_000;
/** Today in UTC, as `YYYY-MM-DD`. */
export const today = () => new Date().toISOString().slice(0, 10);

const caches = new Set<{ clear(): void }>();
const listeners: [prefix: string, then: (rest: string) => void][] = [];
let hearing = false;

/**
 * `load` answered from memory for `ttl` ms (0: as long as it's kept), calls at once sharing one load, the least
 * recently asked going past `max`. `always` keeps answers while the broker isn't heard too, for those no event changes.
 */
export function cached<A extends unknown[], T>(
  load: (...args: A) => Promise<T>,
  { ttl = 300_000, max = 1000, always = false } = {},
) {
  // a load still running when its answer is dropped is given up on: who waits for it loads again. the cache's
  // keys() leaves those out, so they're known here
  const loading = new Map<string, number>();
  const dropped = new WeakSet<object>();
  const kept = new LRUCache<string, { value: T }, unknown[]>({
    max,
    ttl,
    fetchMethod: async (key, _old, { context, signal }) => {
      signal.addEventListener("abort", () => dropped.add(signal.reason));
      loading.set(key, (loading.get(key) ?? 0) + 1);
      try {
        return { value: await load(...(context as A)) };
      } finally {
        if (loading.get(key) === 1) loading.delete(key);
        else loading.set(key, loading.get(key)! - 1);
      }
    },
  });
  const get = async (...args: A): Promise<T> => {
    if (!hearing && !always) return load(...args);
    try {
      return (await kept.fetch(JSON.stringify(args), { context: args }))!.value;
    } catch (error) {
      if (dropped.has(error as object)) return load(...args);
      throw error;
    }
  };
  const cache = {
    /** Forgets the answers to the arguments `test` picks. */
    drop(test: (...args: A) => boolean) {
      for (const key of [...kept.keys(), ...loading.keys()])
        if (test(...(JSON.parse(key) as A))) kept.delete(key);
    },
    clear: () => kept.clear(),
  };
  caches.add(cache);
  return Object.assign(get, cache);
}

/** Runs `then` with the rest of each changed topic starting with `prefix`. */
export function whenChanged(prefix: string, then: (rest: string) => void) {
  listeners.push([prefix, then]);
}

export function changed(topic: string) {
  for (const [prefix, then] of listeners)
    if (topic.startsWith(prefix)) then(topic.slice(prefix.length));
}

/** Whether the broker is heard. Every cache starts over either way, events may have been missed. */
export function heard(now: boolean) {
  hearing = now;
  forgetAll();
}

export function forgetAll() {
  for (const cache of caches) cache.clear();
}
