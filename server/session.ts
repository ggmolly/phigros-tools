import { createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { getCookie, type H3Event, HTTPError } from "nitro/h3";
import type { SaveDocumentV1 } from "../src/document";
import { openArchive, parseArchive } from "../src/save";
import { ownerOf, signed } from "./auth";
import { cached, whenChanged } from "./cache";
import { config } from "./config";
import { db } from "./db";
import { playerId } from "./players";
import { profilePage } from "./profiles";
import { activeOf } from "./punishments";
import { savedAt, savedSummary, saveFile } from "./saves";
import { players } from "./schema";

// the cookie of a browser signed in to a Phigros++ profile, so pages render with the player's save on the server: their
// id and the device key that signed in, signed by the server. it's refused once that device is removed
export const SESSION = "ppp";
const DOMAIN = "phigros.tools session v1\0";

const mac = (value: string) =>
  createHmac("sha256", config.hash_secret)
    .update(DOMAIN + value)
    .digest("base64url");

export const sessionValue = (id: string, device: Uint8Array) => {
  const value = `${id}.${Buffer.from(device).toString("hex")}`;
  return `${value}.${mac(value)}`;
};

// the device may have been removed since
export function sessionClaim(cookie: string | undefined) {
  const [id, device, signature] = cookie?.split(".") ?? [];
  if (!id || !device || !signature) return undefined;
  const expected = Buffer.from(mac(`${id}.${device}`));
  if (expected.length !== signature.length || !timingSafeEqual(expected, Buffer.from(signature)))
    return undefined;
  return { id, device: Buffer.from(device, "hex") };
}

export const sessionPlayer = (cookie: string | undefined) =>
  sessionClaim(cookie) ? sessionOf(cookie!) : Promise.resolve(undefined);

// the player and the device a browser's cookie is signed in as, for the GET routes that answer the signed ones
export async function signedIn(event: H3Event) {
  const cookie = getCookie(event, SESSION);
  const who = await sessionPlayer(cookie);
  if (!who) throw HTTPError.status(401, "Not signed in");
  return { ...who, device: sessionClaim(cookie)!.device };
}

// the shadow banned player asking, "" for anyone else: they alone see themself listed
// a browser has its cookie, the game can't send one and signs a POST
export async function seerOf(event: H3Event) {
  const id =
    event.req.method === "POST"
      ? playerId((await signed(event)).key)
      : (await sessionPlayer(getCookie(event, SESSION)))?.id;
  return id && (await activeOf(id))?.kind === "shadow" ? id : "";
}

const sessionOf = cached(
  async (cookie: string) => {
    const claim = sessionClaim(cookie)!;
    const [who] = await db
      .select({ id: players.id, key: players.key, roles: players.roles })
      .from(players)
      .where(eq(players.id, claim.id));
    if (!who) return undefined;
    // the profile's own key, or a device added to it and not removed
    const owner = await ownerOf(claim.device);
    return owner && Buffer.from(owner).equals(who.key) ? who : undefined;
  },
  { ttl: 60_000 },
);
// a device signed out or removed announces its player, and so does a role given or taken back
whenChanged("player:", (id) => sessionOf.drop((cookie) => cookie.startsWith(`${id}.`)));

// the uploaded save read once per upload, it's read for every page the player opens
const documentOf = cached(
  async (id: string, at: number): Promise<SaveDocumentV1> => {
    const archive = await openArchive(readFileSync(saveFile(id)));
    const summary = await savedSummary(id);
    return parseArchive(archive, {
      cloudUpdatedAt: new Date(at).toISOString(),
      ...(summary ? { summary } : {}),
    });
  },
  { ttl: 3_600_000, max: 32, always: true },
);

// leaves out the profile's bests (two thirds of it), which only the player page shows and fetches itself
export async function home(id: string) {
  const [page, at] = await Promise.all([profilePage(id), savedAt(id, "saves")]);
  if (!page) return undefined;
  const profile = { ...page, top: [] };
  if (at === undefined) return { id, profile, document: undefined };
  return { id, profile, document: await documentOf(id, at) };
}
