import { and, eq, gt, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { HTTPError } from "nitro/h3";
import { chartRks, pointsOf } from "../src/metrics";
import type { PlayerName } from "../src/plays";
import { ROLES, type Role } from "../src/roles";
import { cached, DAY, whenChanged } from "./cache";
import { config } from "./config";
import { db, lock, type Tx } from "./db";
import * as t from "./schema";
import { addTotals } from "./tell";

const seenAt = new Map<string, number>();

export async function markSeen(key: Uint8Array) {
  const hex = Buffer.from(key).toString("hex");
  const now = Date.now();
  if (now - (seenAt.get(hex) ?? 0) < 60_000) return;
  seenAt.set(hex, now);
  await db.update(t.players).set({ seen: now }).where(eq(t.players.key, key));
}

const NUMBERS = 9999;
const NAME_LENGTH = 32;
const INTRO_LENGTH = 500;

const HOLDERS: Record<Role, string[]> = { admin: config.admins };

export function rolesOf(key: Uint8Array): Role[] {
  const hex = Buffer.from(key).toString("hex");
  return ROLES.filter((role) => HOLDERS[role].includes(hex));
}

export const playerId = (key: Uint8Array) => Buffer.from(key.subarray(0, 6)).toString("hex");

// drops unicode "other" characters (controls, bidi overrides, zero widths) and straightens curly quotes,
// which the game's font draws as wide as a CJK character
export function clean(name: string, length = NAME_LENGTH): string {
  const cleaned = name
    .normalize("NFC")
    .replace(/\s+/gu, " ")
    .replace(/\p{C}/gu, "")
    .replace(/[‘’]/gu, "'")
    .replace(/[“”]/gu, '"')
    .trim();
  return [...cleaned].slice(0, length).join("");
}
export const fold = (name: string) => name.normalize("NFKC").toLowerCase();

// line breaks stay (at most two in a row), the other unicode "other" characters go
function cleanIntro(intro: string): string {
  const cleaned = intro
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\P{C}\n]/gu, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return [...cleaned].slice(0, INTRO_LENGTH).join("");
}

type Named = "id" | "name" | "number" | "avatar";
// of the players table or an alias of it
export const nameIn = <T extends Record<Named, AnyPgColumn>>(of: T): Pick<T, Named> => ({
  id: of.id,
  name: of.name,
  number: of.number,
  avatar: of.avatar,
});
export const NAME = nameIn(t.players);

export const keyOf = cached(
  async (id: string) => {
    const [found] = await db
      .select({ key: t.players.key })
      .from(t.players)
      .where(eq(t.players.id, id));
    return found?.key;
  },
  { ttl: DAY, max: 10_000 },
);
// a player registering announces their id (server/routes/api/profile.put.ts)
whenChanged("player:", (id) => keyOf.drop((of) => of === id));

// an id is a prefix of the key, so no database read is needed
export const mayHold = (id: string, role: Role) => HOLDERS[role].some((hex) => hex.startsWith(id));

export async function player(key: Uint8Array): Promise<PlayerName | undefined> {
  const [found] = await db.select(NAME).from(t.players).where(eq(t.players.key, key));
  return found;
}

// the number stays when it's free for the new name, else a random free one: the client never picks it
// "GUEST" is the name of a guest who never set one
export async function setName(key: Uint8Array, raw: string): Promise<PlayerName> {
  const name = clean(raw);
  if (!name || name === "GUEST") throw new HTTPError({ status: 400, body: { code: "no-name" } });
  const folded = fold(name);
  return db.transaction(async (tx) => {
    // two keys taking a name at once wait here, so each draws a number the other didn't
    await lock(tx, key);
    await lock(tx, `name:${folded}`);
    const [current] = await tx
      .select({ ...NAME, fold: t.players.fold })
      .from(t.players)
      .where(eq(t.players.key, key));
    const id = current?.id ?? playerId(key);
    const avatar = current?.avatar ?? "";
    if (current?.name === name) return { id, name, number: current.number, avatar };
    const taken = await tx
      .select({ number: t.players.number })
      .from(t.players)
      .where(eq(t.players.fold, folded));
    const used = new Set(taken.map((row) => row.number));
    if (current?.fold === folded) used.delete(current.number);
    let number = current && !used.has(current.number) ? current.number : 0;
    if (!number) {
      const free = Array.from({ length: NUMBERS }, (_, i) => i + 1).filter((n) => !used.has(n));
      if (!free.length) throw new HTTPError({ status: 409, body: { code: "name-full" } });
      number = free[Math.floor(Math.random() * free.length)]!;
    }
    if (current)
      await tx.update(t.players).set({ name, fold: folded, number }).where(eq(t.players.key, key));
    else {
      if ((await tx.select(NAME).from(t.players).where(eq(t.players.id, id))).length)
        throw new HTTPError({ status: 409, body: { code: "id-taken" } });
      await tx
        .insert(t.players)
        .values({ key, id, name, fold: folded, number, created: Date.now() });
    }
    return { id, name, number, avatar };
  });
}

// intro is "" for the game's placeholder or when not shared, avatar and background "" for the game's defaults
// returns whether the leaderboards now show them otherwise
export async function setLook(
  key: Uint8Array,
  look: { intro: string; avatar: string; background: string; unlisted: boolean },
) {
  const short = (value: string) => clean(value).slice(0, 128);
  const [row] = await db
    .update(t.players)
    .set({
      intro: cleanIntro(look.intro),
      avatar: short(look.avatar),
      background: short(look.background),
      unlisted: look.unlisted,
    })
    .where(eq(t.players.key, key))
    .returning({
      moved: sql<boolean>`old.avatar <> new.avatar or old.unlisted <> new.unlisted`,
    });
  return !!row?.moved;
}

// rks_at keeps when the RKS last changed, so the earlier player to reach it ranks first
export async function setRks(tx: Tx, key: Uint8Array, rks: number) {
  const now = Date.now();
  const { players } = t;
  const [row] = await tx
    .update(players)
    .set({
      rks_at: sql`case when ${players.rks} <> ${rks} then ${now} else ${players.rks_at} end`,
      rks,
    })
    .where(eq(players.key, key))
    .returning({
      moved: sql<boolean>`old.rks <> new.rks`,
      counted: sql<number>`(new.rks > 0)::int - (old.rks > 0)::int`,
    });
  // sent before the transaction ends: if it fails, the bot's count stays wrong until it reads the totals again
  if (row?.counted) void addTotals({ players: row.counted });
  return !!row?.moved;
}

// the fan charts that pay points: shown, and worth something
export const paying = and(eq(t.fan_charts.hidden, false), gt(t.fan_charts.worth, 0));

// `official` are the values of the bests on the game's charts, those on fan charts are read here, each on the
// file it was played on
export async function setPoints(tx: Tx, key: Uint8Array, official: number[]) {
  const { fan_bests, fan_charts, fan_replays, players } = t;
  const fans = await tx
    .select({ accuracy: fan_bests.accuracy, worth: fan_charts.worth })
    .from(fan_bests)
    .innerJoin(fan_replays, eq(fan_replays.sha256, fan_bests.sha256))
    .innerJoin(fan_charts, eq(fan_charts.hash, fan_replays.hash))
    .where(and(eq(fan_bests.key, key), paying));
  const points = pointsOf([...official, ...fans.map((fan) => chartRks(fan.accuracy, fan.worth!))]);
  const [row] = await tx
    .update(players)
    .set({ points })
    .where(eq(players.key, key))
    .returning({ moved: sql<boolean>`old.points <> new.points` });
  return !!row?.moved;
}
