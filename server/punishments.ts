import { createHmac } from "node:crypto";
import { and, desc, eq, getTableColumns, gt, isNull, ne, type SQL, sql } from "drizzle-orm";
import { type AnyPgColumn, alias } from "drizzle-orm/pg-core";
import { HTTPError } from "nitro/h3";
import type { Asked } from "../src/bot";
import type { PlayerName } from "../src/plays";
import {
  type Ban,
  DAY,
  PERMANENT_DAYS,
  type PublicPunishment,
  type PunishmentKind,
  permanent,
  stateOf,
} from "../src/punishments";
import { topics } from "../src/topics";
import { cached, whenChanged } from "./cache";
import { config } from "./config";
import { db } from "./db";
import { NAME, nameIn, playerId } from "./players";
import { announce } from "./queue";
import { discord_punishments, hardware, players, punishments } from "./schema";

// the database's clock, so a query kept in a constant still knows when a punishment ended
const NOW = sql`(extract(epoch from now()) * 1000)`;
const running = (u: SQL) => sql`${u}.lifted is null and ${u}.expires > ${NOW}`;
const runs = and(isNull(punishments.lifted), gt(punishments.expires, NOW));

// whether the player of `key` is under a punishment now, for a where clause
export const punished = (key: SQL | AnyPgColumn) =>
  sql<boolean>`exists (select 1 from punishments u where u.player = ${key} and ${running(sql`u`)})`;

// its kind, null without one
export const punishedAs = (key: SQL | AnyPgColumn) =>
  sql<PunishmentKind | null>`(select u.kind from punishments u where u.player = ${key}
    and ${running(sql`u`)} order by u.created desc limit 1)`;

// the running punishments by player id, the newest winning
const active = cached(
  async () => {
    const rows = await db
      .select({ ...getTableColumns(punishments), of: players.id })
      .from(punishments)
      .innerJoin(players, eq(players.key, punishments.player))
      .where(runs)
      .orderBy(punishments.created);
    return new Map(rows.map((row) => [row.of, row]));
  },
  { ttl: 60_000 },
);
whenChanged("ranking", () => active.clear());

export async function activeOf(id: string) {
  const row = (await active()).get(id);
  return row && row.expires > Date.now() ? row : undefined;
}

export async function banOf(id: string): Promise<Ban | undefined> {
  const row = await activeOf(id);
  return row?.kind === "ban"
    ? { message: row.message, created: row.created, expires: row.expires }
    : undefined;
}

export async function syncing(id: string) {
  if ((await activeOf(id))?.no_sync)
    throw new HTTPError({ status: 403, body: { code: "punished" } });
}

// what the player's game is told. a shadow ban without a message that leaves sync alone says nothing
export async function noticeOf(key: Uint8Array) {
  const [row] = await db
    .select()
    .from(punishments)
    .where(and(eq(punishments.player, key), runs))
    .orderBy(desc(punishments.created))
    .limit(1);
  if (!row || (row.kind === "shadow" && !row.message && !row.no_sync)) return undefined;
  return {
    id: row.id,
    banned: row.kind === "ban",
    message: row.message,
    expires: row.expires,
    permanent: permanent(row),
    noSync: row.no_sync,
    notice: row.told === null,
  };
}

export async function read(key: Uint8Array, id: number) {
  await db
    .update(punishments)
    .set({ told: Date.now() })
    .where(and(eq(punishments.id, id), eq(punishments.player, key), isNull(punishments.told)));
}

export async function punish(
  asked: {
    id: string;
    kind: PunishmentKind;
    until: number | null;
    message: string;
    noSync: boolean;
    devices: boolean;
  },
  by: Uint8Array,
) {
  const now = Date.now();
  const expires = asked.until ?? now + PERMANENT_DAYS * DAY;
  if (expires <= now || expires > now + PERMANENT_DAYS * DAY)
    throw HTTPError.status(400, "Bad end");
  return db.transaction(async (tx) => {
    const [found] = await tx
      .select({ key: players.key, ...NAME })
      .from(players)
      .where(eq(players.id, asked.id));
    if (!found) throw HTTPError.status(404);
    const { key, ...player } = found;
    await tx
      .update(punishments)
      .set({ lifted: now })
      .where(
        and(eq(punishments.player, key), isNull(punishments.lifted), gt(punishments.expires, now)),
      );
    await tx.insert(punishments).values({
      player: key,
      kind: asked.kind,
      message: asked.message.trim(),
      no_sync: asked.noSync,
      devices: asked.devices,
      by,
      created: now,
      expires,
    });
    return { player: player as PlayerName, created: now, expires };
  });
}

// the id of the player it was lifted from
export async function lift(id: number) {
  const now = Date.now();
  const [found] = await db
    .update(punishments)
    .set({ lifted: now })
    .where(and(eq(punishments.id, id), isNull(punishments.lifted), gt(punishments.expires, now)))
    .returning({ player: punishments.player });
  if (!found) throw HTTPError.status(404);
  return playerId(found.player);
}

const admin = alias(players, "admin");

// for admins, the newest first
export async function listPunishments(of?: Uint8Array) {
  const rows = await db
    .select({ ...getTableColumns(punishments), player: NAME, by: nameIn(admin) })
    .from(punishments)
    .innerJoin(players, eq(players.key, punishments.player))
    .leftJoin(admin, eq(admin.key, punishments.by))
    .where(of ? eq(punishments.player, of) : undefined)
    .orderBy(desc(punishments.created))
    .limit(200);
  return rows.map((row) => ({ ...row, state: stateOf(row) }));
}

// the public bans, the newest first
export async function bans(): Promise<PublicPunishment[]> {
  const rows = await db
    .select({
      id: punishments.id,
      player: NAME,
      message: punishments.message,
      created: punishments.created,
      expires: punishments.expires,
      lifted: punishments.lifted,
    })
    .from(punishments)
    .innerJoin(players, eq(players.key, punishments.player))
    .where(eq(punishments.kind, "ban"))
    .orderBy(desc(punishments.created))
    .limit(200);
  return rows.map(({ lifted, ...row }) => ({
    ...row,
    on: "game",
    kind: "ban",
    state: stateOf({ ...row, lifted }),
  }));
}

const given = discord_punishments;
const ongoing = () => and(isNull(given.lifted), gt(given.expires, Date.now()));

// a timeout or a ban takes the place of the one running, as Discord keeps one
export async function punishDiscord({ until, ...asked }: Asked["punished"][0]) {
  const now = Date.now();
  const warning = asked.kind === "warning";
  const expires = warning ? now : (until ?? now + PERMANENT_DAYS * DAY);
  const before = await db.transaction(async (tx) => {
    const before = await tx.$count(given, eq(given.discord, asked.discord));
    if (!warning)
      await tx
        .update(given)
        .set({ lifted: now })
        .where(and(eq(given.discord, asked.discord), ongoing()));
    await tx.insert(given).values({ ...asked, created: now, expires });
    return before;
  });
  if (!warning) void announce(topics.punishments);
  return { before };
}

export const runningDiscord = () =>
  db
    .select({ id: given.id, discord: given.discord, kind: given.kind })
    .from(given)
    .where(ongoing());

export async function liftDiscord({ id }: Asked["lifted"][0]) {
  await db
    .update(given)
    .set({ lifted: Date.now() })
    .where(and(eq(given.id, id), ongoing()));
  void announce(topics.punishments);
  return null;
}

// the timeouts and bans of the Discord server, the newest first
export async function discordBans(): Promise<PublicPunishment[]> {
  const rows = await db
    .select({
      id: given.id,
      name: given.name,
      kind: given.kind,
      message: given.message,
      created: given.created,
      expires: given.expires,
      lifted: given.lifted,
    })
    .from(given)
    .where(ne(given.kind, "warning"))
    .orderBy(desc(given.created))
    .limit(200);
  return rows.map(({ lifted, ...row }) => ({
    ...row,
    on: "discord",
    state: stateOf({ ...row, lifted }),
  }));
}

const hardwareOf = (reported: string) =>
  createHmac("sha256", config.hash_secret)
    .update(`phigros.tools device v1\0${reported}`)
    .digest("hex")
    .slice(0, 32);

// another profile punished with its devices was seen on this one
export async function refuseDevice(player: Uint8Array, reported?: string) {
  if (!reported) return;
  const [other] = await db
    .select({ id: hardware.id })
    .from(hardware)
    .innerJoin(
      punishments,
      and(eq(punishments.player, hardware.player), eq(punishments.devices, true), runs),
    )
    .where(and(eq(hardware.id, hardwareOf(reported)), ne(hardware.player, player)))
    .limit(1);
  if (other) throw new HTTPError({ status: 403, body: { code: "device" } });
}

export async function keepDevice(player: Uint8Array, reported?: string, tool?: string) {
  if (!reported) return;
  const seen = Date.now();
  const used = tool ? { tool, tooled: seen } : {};
  await db
    .insert(hardware)
    .values({ id: hardwareOf(reported), player, seen, ...used })
    .onConflictDoUpdate({ target: [hardware.id, hardware.player], set: { seen, ...used } });
}

const other = alias(hardware, "other");

// for admins, the devices of a profile and the other profiles seen on each
export async function devicesOf(key: Uint8Array) {
  const rows = await db
    .select({
      id: hardware.id,
      seen: hardware.seen,
      tool: hardware.tool,
      tooled: hardware.tooled,
      other: NAME,
    })
    .from(hardware)
    .leftJoin(other, and(eq(other.id, hardware.id), ne(other.player, hardware.player)))
    .leftJoin(players, eq(players.key, other.player))
    .where(eq(hardware.player, key))
    .orderBy(desc(hardware.seen));
  type Device = { id: string; seen: number; tool: string | null; tooled: number | null };
  const found = new Map<string, Device & { others: PlayerName[] }>();
  for (const { other, ...seen } of rows) {
    const device = found.get(seen.id) ?? { ...seen, others: [] };
    if (other) device.others.push(other);
    found.set(seen.id, device);
  }
  return [...found.values()];
}
