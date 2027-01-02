import { LRUCache } from "lru-cache";

// answers kept in memory until the broker says what they show changed (server/live.ts, src/topics.ts). nothing is
// kept while the broker isn't heard, as a lost event would leave an answer wrong
export const HOUR = 3_600_000;
export const DAY = 86_400_000;
export const today = () => new Date().toISOString().slice(0, 10);

const caches = new Set<{ clear(): void }>();
const listeners: [prefix: string, then: (rest: string) => void][] = [];
let hearing = false;

// `ttl` 0 keeps an answer until it's dropped, calls at once share one load, the least recently asked go past `max`
// `always` keeps answers while the broker isn't heard too, for those no event changes
// `bytes` is the most they take together, each measured by `size`
export function cached<A extends unknown[], T>(
  load: (...args: A) => Promise<T>,
  {
    ttl = 300_000,
    max = 1000,
    always = false,
    bytes,
    size,
  }: {
    ttl?: number;
    max?: number;
    always?: boolean;
    bytes?: number;
    size?: (value: T) => number;
  } = {},
) {
  // a load still running when its answer is dropped is given up on: who waits for it loads again. the cache's
  // keys() leaves those out, so they're known here
  const loading = new Map<string, number>();
  const dropped = new WeakSet<object>();
  const kept = new LRUCache<string, { value: T }, unknown[]>({
    max,
    ttl,
    ...(size && { maxSize: bytes, sizeCalculation: ({ value }) => size(value) }),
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
    drop(test: (...args: A) => boolean) {
      for (const key of [...kept.keys(), ...loading.keys()])
        if (test(...(JSON.parse(key) as A))) kept.delete(key);
    },
    clear: () => kept.clear(),
  };
  caches.add(cache);
  return Object.assign(get, cache);
}

export function whenChanged(prefix: string, then: (rest: string) => void) {
  listeners.push([prefix, then]);
}

export function changed(topic: string) {
  for (const [prefix, then] of listeners)
    if (topic.startsWith(prefix)) then(topic.slice(prefix.length));
}

// every cache starts over either way, as events may have been missed
export function heard(now: boolean) {
  hearing = now;
  forgetAll();
}

export function forgetAll() {
  for (const cache of caches) cache.clear();
}
