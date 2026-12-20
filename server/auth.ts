import { createPublicKey, verify } from "node:crypto";
import type { Peer } from "crossws";
import { eq, lt } from "drizzle-orm";
import { assertBodySize, type H3Event, HTTPError } from "nitro/h3";
import * as v from "valibot";
import type { PlayerName } from "../src/plays";
import { DAY, HOUR } from "./cache";
import { addressOf } from "./client";
import { db } from "./db";
import { log } from "./log";
import { markSeen, player, playerId } from "./players";
import { activeOf, syncing } from "./punishments";
import * as t from "./schema";
import { fail, limiter } from "./socket";

// spki der header of a raw ed25519 public key
const SPKI = Buffer.from("302a300506032b6570032100", "hex");
const MAX_BODY = 8 * 1024 * 1024;
// the same key signs replays, so requests sign with their own prefix
const DOMAIN = "phigros.tools request v1\0";
// every signing key is stored in t.keys, so an address may bring 10 new ones an hour at most
const keying = limiter({ key: 10 }, HOUR);

// a device's owner, undefined once removed, else the key itself
export async function ownerOf(key: Uint8Array) {
  const [device] = await db
    .select({ owner: t.devices.owner, removed: t.devices.removed })
    .from(t.devices)
    .where(eq(t.devices.key, key));
  return device ? (device.removed ? undefined : device.owner) : key;
}

export function verifySignature(
  key: Uint8Array,
  message: Uint8Array,
  signature: Uint8Array,
): boolean {
  const publicKey = createPublicKey({
    key: Buffer.concat([SPKI, key]),
    format: "der",
    type: "spki",
  });
  return verify(null, message, publicKey, signature);
}

// the game signs `domain` then the greeting nonce, gets the profile's `key` and signing `device` or is told why not
export async function socketPlayer(
  peer: Peer,
  kind: string,
  domain: string,
  nonce: string,
  m: { key: string; sig: string },
): Promise<{ player: PlayerName; key: Uint8Array; device: Uint8Array } | undefined> {
  const refused = (code: string) => {
    log.warn(`${kind}.auth.refused`, { code });
    fail(peer, code);
    return undefined;
  };
  const key = Buffer.from(m.key, "hex");
  if (!verifySignature(key, Buffer.from(domain + nonce), Buffer.from(m.sig, "hex")))
    return refused("auth");
  const owner = await ownerOf(key);
  const found = owner && (await player(owner));
  if (!owner || !found) return refused("no-profile");
  await markSeen(owner);
  return { player: found, key: owner, device: key };
}

// Unity can't set headers, so the body is key (32 B), signature (64 B) of `DOMAIN<METHOD> <path and query>\n<time><body>`,
// time (i64 LE ms) and body. a stale time gets 409 with the last one, so a clock that ran ahead catches up
export async function signed(
  event: H3Event,
): Promise<{ key: Uint8Array; device: Uint8Array; body: Uint8Array }> {
  assertBodySize(event, MAX_BODY);
  const bytes = new Uint8Array(await event.req.arrayBuffer());
  if (bytes.length < 104) throw HTTPError.status(400);
  const key = bytes.subarray(0, 32);
  const signature = bytes.subarray(32, 96);
  const message = bytes.subarray(96);
  const time = Number(Buffer.from(message.buffer, message.byteOffset, 8).readBigInt64LE());
  const signedBytes = Buffer.concat([
    Buffer.from(`${DOMAIN}${event.req.method} ${event.url.pathname}${event.url.search}\n`),
    message,
  ]);
  if (!verifySignature(key, signedBytes, signature)) throw HTTPError.status(401, "Bad signature");
  if (Math.abs(time - Date.now()) > DAY) throw HTTPError.status(401, "Bad time");
  const [known] = await db.select({ key: t.keys.key }).from(t.keys).where(eq(t.keys.key, key));
  if (!known && keying(addressOf(event.req), "key"))
    throw HTTPError.status(429, "Too many new keys");
  // a single statement, so of a request sent twice at once only one moves the time
  const [moved] = await db
    .insert(t.keys)
    .values({ key, last_time: time })
    .onConflictDoUpdate({
      target: t.keys.key,
      set: { last_time: time },
      setWhere: lt(t.keys.last_time, time),
    })
    .returning({ key: t.keys.key });
  if (!moved) {
    const [{ last }] = await db
      .select({ last: t.keys.last_time })
      .from(t.keys)
      .where(eq(t.keys.key, key));
    throw new HTTPError({ status: 409, message: "Old time", body: { last } });
  }
  const owner = await ownerOf(key);
  if (!owner) throw new HTTPError({ status: 403, body: { code: "removed" } });
  await markSeen(owner);
  event.context.player = playerId(owner);
  return { key: owner, device: key, body: message.subarray(8) };
}

export async function signedPlayer(event: H3Event) {
  const request = await signed(event);
  const found = await player(request.key);
  if (!found) throw HTTPError.status(403, "Not registered");
  return { ...request, found };
}

// socketPlayer for what's played with others (rooms, friends): a banned player is refused, as "no-profile" to a
// game older than the code
export async function socketRival(
  peer: Peer,
  kind: string,
  domain: string,
  nonce: string,
  m: { key: string; sig: string; protocol: number },
) {
  const who = await socketPlayer(peer, kind, domain, nonce, m);
  if (!who || (await activeOf(who.player.id))?.kind !== "ban") return who;
  log.warn(`${kind}.auth.refused`, { code: "banned" });
  fail(peer, m.protocol >= 3 ? "banned" : "no-profile");
  return undefined;
}

// a registered player no ban keeps from the others
export async function signedRival(event: H3Event) {
  const request = await signedPlayer(event);
  if ((await activeOf(request.found.id))?.kind === "ban")
    throw new HTTPError({ status: 403, body: { code: "banned" } });
  return request;
}

// a registered player whose punishment doesn't stop their sync
export async function signedSync(event: H3Event) {
  const request = await signedPlayer(event);
  await syncing(request.found.id);
  return request;
}

export function signedJson<Schema extends v.GenericSchema>(schema: Schema, body: Uint8Array) {
  try {
    return v.parse(schema, JSON.parse(new TextDecoder().decode(body)));
  } catch (error) {
    throw HTTPError.status(400, (error as Error).message);
  }
}
