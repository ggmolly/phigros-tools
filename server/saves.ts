import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { eq } from "drizzle-orm";
import { unzipSync, zipSync } from "fflate";
import { type H3Event, HTTPError } from "nitro/h3";
import { MODULE_NAMES } from "../src/modules";
import { pack, unpack } from "../src/signing";
import { signed } from "./auth";
import { cached, whenChanged } from "./cache";
import { db, lock } from "./db";
import { or404 } from "./page";
import { player } from "./players";
import { syncing } from "./punishments";
import { declaredLines } from "./records";
import { offers, saves } from "./schema";

// a zip of the save's modules still encrypted the game's way (src/save.ts) and its base64 CloudSaveSummary
// the offer is a save sent from the site that the game offers to load once
const DIR = "./data/saves";
mkdirSync(DIR, { recursive: true });

export type Slot = "saves" | "offers";
const FILE = { saves: "", offers: ".offer" };
const MAX = 4 * 1024 * 1024;
const TABLES = { saves, offers };
const path = (slot: Slot, id: string) => `${DIR}/${id}${FILE[slot]}.zip`;

async function stored(slot: Slot, id: string) {
  const [row] = await db.select().from(TABLES[slot]).where(eq(TABLES[slot].id, id));
  return row;
}

// as Phigros++ sends them (see pack)
export async function storeSave(id: string, body: Uint8Array, slot: Slot = "saves") {
  if (body.length > MAX) throw HTTPError.status(413, "Save too large");
  let unpacked: Record<string, Uint8Array>;
  try {
    unpacked = unpack(body);
  } catch {
    throw HTTPError.status(400, "Not a save");
  }
  const { summary, ...files } = unpacked;
  if (Object.keys(files).sort().join() !== [...MODULE_NAMES].sort().join())
    throw HTTPError.status(400, "Not a save");
  const zip = zipSync(files);
  const row = {
    updated: Date.now(),
    size: zip.length,
    summary: summary ? new TextDecoder().decode(summary) : null,
  };
  // the lock keeps the file and its row from two uploads at once
  await db.transaction(async (tx) => {
    await lock(tx, id);
    await Bun.write(path(slot, id), zip);
    await tx
      .insert(TABLES[slot])
      .values({ id, ...row })
      .onConflictDoUpdate({ target: TABLES[slot].id, set: row });
  });
  savedAt.drop((of) => of === id);
  return row.updated;
}

// packed like it was sent, for the game's CloudSaveManager.LoadFromFolder: only the player who stored it gets it
export async function sendSave(event: H3Event, slot: Slot) {
  const { key } = await signed(event);
  const { id } = or404(await player(key));
  await syncing(id);
  const row = or404(await stored(slot, id));
  const encoder = new TextEncoder();
  const files = pack({
    updated: encoder.encode(String(row.updated)),
    typed: encoder.encode(await declaredLines(key)),
    ...(row.summary ? { summary: encoder.encode(row.summary) } : {}),
    ...unzipSync(readFileSync(path(slot, id))),
  });
  return new Response(files, { headers: { "content-type": "application/octet-stream" } });
}

export const saveFile = (id: string) => path("saves", id);
export const savedSummary = async (id: string) => (await stored("saves", id))?.summary ?? undefined;

export const savedAt = cached(async (id: string, slot: Slot) => (await stored(slot, id))?.updated);
whenChanged("player:", (id) => savedAt.drop((of) => of === id));

export async function dropOffer(id: string) {
  await db.delete(offers).where(eq(offers.id, id));
  rmSync(path("offers", id), { force: true });
  savedAt.drop((of) => of === id);
}
