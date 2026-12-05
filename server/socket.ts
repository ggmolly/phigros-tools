import { randomBytes } from "node:crypto";
import type { Peer } from "crossws";
import * as v from "valibot";
import { log } from "./log";

// what the game's sockets share (server/rooms.ts, friends.ts and editor.ts)

export const MAX_MESSAGE = 16_384; // frames are the longest
export const MINUTE = 60_000;

/** What a socket's turn does when it throws: the game hears it by losing the connection, and connects again. */
export const failed = (peer?: Peer) => (error: unknown) => {
  log.error("socket.failed", { error });
  peer?.close(1011, "Try again");
};

export const send = (peer: Peer | undefined, message: object) =>
  peer?.send(JSON.stringify(message));
export const fail = (peer: Peer, code: string) => send(peer, { t: "error", code });

export const text = (max: number) => v.pipe(v.string(), v.maxLength(max));
export const hex = (bytes: number) =>
  v.pipe(v.string(), v.regex(/^[0-9a-f]*$/), v.length(bytes * 2));
export const count = (max: number) =>
  v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(max));
export const Auth = v.object({ t: v.literal("auth"), key: hex(32), sig: hex(64) });
export const Base64 = v.pipe(
  v.string(),
  v.regex(/^[A-Za-z0-9+/]*={0,2}$/),
  v.maxLength(MAX_MESSAGE),
);

/** Greets a socket with the nonce its game signs. */
export function greet(peer: Peer): string {
  const nonce = randomBytes(16).toString("hex");
  send(peer, { t: "hello", nonce });
  return nonce;
}

/** What a socket said as its schema reads it, at most `max` characters. One saying anything else is closed. */
export function heard<Schema extends v.GenericSchema>(
  peer: Peer,
  schema: Schema,
  raw: string,
  max = MAX_MESSAGE,
) {
  try {
    if (raw.length > max) throw new Error("too long");
    return v.parse(schema, JSON.parse(raw));
  } catch {
    // a game and a server that don't speak the same show here. what it said may hold a password: only its size is kept
    log.warn("socket.bad", {
      path: peer.request.url.replace(/^.*?\/api/, "/api"),
      size: raw.length,
    });
    peer.close(1003, "Not a message");
  }
}

/**
 * Whether a player asked for something as often as a window allows (`limits` is how many times a window, a minute
 * unless told, for each kind), which counts this time otherwise.
 */
export function limiter<Kind extends string>(limits: Record<Kind, number>, window = MINUTE) {
  // when each player last asked for each thing, within the window: their game and the site count together
  type Asked = Partial<Record<Kind, number[]>>;
  const asking = new Map<string, Asked>();
  // who asked nothing within the window is forgotten
  setInterval(() => {
    const now = Date.now();
    for (const [id, asked] of asking)
      if (Object.values(asked).every((times) => now - ((times as number[]).at(-1) ?? 0) >= window))
        asking.delete(id);
  }, window).unref();
  return (id: string, kind: Kind) => {
    const now = Date.now();
    const asked: Asked = asking.get(id) ?? {};
    const times = (asked[kind] ?? []).filter((time) => now - time < window);
    asked[kind] = times;
    asking.set(id, asked);
    if (times.length >= limits[kind]) return true;
    times.push(now);
    return false;
  };
}
