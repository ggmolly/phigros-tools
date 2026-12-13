import { randomBytes } from "node:crypto";
import type { Peer } from "crossws";
import * as v from "valibot";
import { log } from "./log";

// what the game's sockets share (server/rooms.ts, friends.ts and editor.ts)

const MAX_MESSAGE = 16_384; // frames are the longest
export const MINUTE = 60_000;

// the game hears a failure by losing the connection, and connects again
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

// protocol: the newest messages the game understands, older games send none (the wiki's Friends.md)
export const Auth = v.object({
  t: v.literal("auth"),
  key: hex(32),
  sig: hex(64),
  protocol: v.optional(count(1000), 0),
});
export const Base64 = v.pipe(
  v.string(),
  v.regex(/^[A-Za-z0-9+/]*={0,2}$/),
  v.maxLength(MAX_MESSAGE),
);

export function greet(peer: Peer): string {
  const nonce = randomBytes(16).toString("hex");
  send(peer, { t: "hello", nonce });
  return nonce;
}

// a socket saying anything else, or more than `max` characters, is closed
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
    // a game and a server that don't speak the same show here. it may hold a password: only its size is kept
    log.warn("socket.bad", {
      path: peer.request.url.replace(/^.*?\/api/, "/api"),
      size: raw.length,
    });
    peer.close(1003, "Not a message");
  }
}

// `limits` is how many times per window (a minute by default) each kind is allowed, a call that's allowed counts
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
