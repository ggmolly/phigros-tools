import { useEffect, useEffectEvent, useState } from "react";
import type { LiveEvent } from "./topics";

export type LiveListener = (event: LiveEvent, data: string) => void;

// an API path a page read and the topics that change it, the server sends it again when one fires
export interface LiveSource {
  path: string;
  topics: (string | false | undefined)[];
}

interface Watch {
  topics: string[];
  push: (data: unknown) => void;
}

// one WebSocket per page (server/live.ts) for the topics and paths of everything mounted
const listeners = new Map<string, Set<LiveListener>>();
const watches = new Map<string, Set<Watch>>();
let socket: WebSocket | undefined;
let retries = 0;
let retry: ReturnType<typeof setTimeout> | undefined;

// the server gets the whole list, once per change of what's mounted
let sending = false;
let sent = "";
function sendTopics() {
  if (sending) return;
  sending = true;
  queueMicrotask(() => {
    sending = false;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    const text = JSON.stringify([
      ...listeners.keys(),
      ...[...watches].map(([path, each]) => ({
        path,
        topics: [...new Set([...each].flatMap((watch) => watch.topics))],
      })),
    ]);
    if (text === sent) return;
    sent = text;
    socket.send(text);
  });
}

export const wsUrl = (path: string) => `${location.origin.replace(/^http/, "ws")}${path}`;

function connect() {
  retry = undefined;
  // a few browsers refuse to open one, their pages just don't update by themselves
  try {
    socket = new WebSocket(wsUrl("/api/ws"));
  } catch {
    return;
  }
  socket.onopen = () => {
    sent = "";
    sendTopics();
    // fetch again what changed while the socket was gone, the server sends the paths again by itself
    if (retries)
      for (const each of listeners.values()) for (const listener of each) listener("change", "");
    retries = 0;
  };
  socket.onmessage = (message) => {
    const { topic, path, event, data } = JSON.parse(message.data);
    if (path !== undefined) for (const watch of watches.get(path) ?? []) watch.push(data);
    else for (const listener of listeners.get(topic) ?? []) listener(event, data);
  };
  socket.onclose = () => {
    socket = undefined;
    if (listeners.size || watches.size)
      retry = setTimeout(connect, Math.min(30_000, 1000 * 2 ** retries++));
  };
}

// closes and reopens the socket so the server reads the new session cookie
export function restartLive() {
  if (!socket) return;
  socket.onclose = socket.onmessage = null;
  socket.close();
  connect();
}

function join<T>(map: Map<string, Set<T>>, key: string, value: T) {
  const each = map.get(key) ?? new Set();
  map.set(key, each.add(value));
  sendTopics();
  if (!socket && !retry) connect();
  return () => {
    each.delete(value);
    if (!each.size) map.delete(key);
    sendTopics();
  };
}

export function useLive(topics: (string | false | undefined)[], listener: LiveListener) {
  const onEvent = useEffectEvent(listener);
  const key = topics.filter(Boolean).join("\n");
  useEffect(() => {
    if (!key) return;
    const stops = key.split("\n").map((topic) => join(listeners, topic, onEvent));
    return () => {
      for (const stop of stops) stop();
    };
  }, [key]);
}

// the latest data of `source`: `initial` (the loader's) until the server pushes, and again whenever `initial` changes
// identity. `transform` turns the pushed JSON into the page's shape, `current` being the data the page has
export function useLiveData<T>(source: LiveSource | false | undefined, initial: T): T;
export function useLiveData<R, T>(
  source: LiveSource | false | undefined,
  initial: T,
  transform: (raw: R, current: T) => T,
): T;
export function useLiveData<T>(
  source: LiveSource | false | undefined,
  initial: T,
  transform?: (raw: unknown, current: T) => T,
): T {
  return useLiveEach([source], [initial], transform)[0]!;
}

// useLiveData for a list of sources, as a song's levels: each item is reset when its own initial changes identity
export function useLiveEach<T, R = T>(
  sources: (LiveSource | false | undefined)[],
  initials: T[],
  transform?: (raw: R, current: T) => T,
): T[] {
  const follows = sources.map((source) =>
    source ? { path: source.path, topics: source.topics.filter(Boolean) as string[] } : undefined,
  );
  const key = JSON.stringify(follows);
  const [state, setState] = useState({ initials, key, data: initials });
  // a push of a path left is dropped, its listener only goes after the render that left it
  const push = useEffectEvent((from: string, index: number, raw: unknown) => {
    if (raw === null) return;
    setState((now) => {
      if (now.key !== from) return now;
      const data = [...now.data];
      data[index] = transform ? transform(raw as R, data[index]!) : (raw as T);
      return { ...now, data };
    });
  });
  useEffect(() => {
    const stops = (JSON.parse(key) as (typeof follows)[number][]).flatMap((follow, index) =>
      follow
        ? [
            join(watches, follow.path, {
              topics: follow.topics,
              push: (raw) => push(key, index, raw),
            }),
          ]
        : [],
    );
    return () => {
      for (const stop of stops) stop();
    };
  }, [key]);
  const same =
    state.initials.length === initials.length && state.initials.every((x, i) => x === initials[i]);
  if (state.key === key && same) return state.data;
  setState({ initials, key, data: initials });
  return initials;
}
