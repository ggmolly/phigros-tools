import { and, eq, gte, lt } from "drizzle-orm";
import type { DiscordSettings } from "../../src/discord";
import type { Locale } from "../../src/i18n/locales";
import { messagesOf } from "../../src/i18n/messages";
import { tagOf } from "../../src/plays";
import { DAY } from "../cache";
import { config } from "../config";
import { db } from "../db";
import { newCode } from "../devices";
import { log } from "../log";
import { player } from "../players";
import {
  discord_codes as codes,
  discord_guilds as guilds,
  discord_users as users,
} from "../schema";
import { edit, type User } from "./discord";

// a code works once, for 10 minutes, one per Discord user at a time (as devices' invites)
const LIFETIME = 10 * 60_000;

export interface Link {
  player: Uint8Array | null;
  settings: DiscordSettings;
}

export async function linkOf(id: string): Promise<Link> {
  const [row] = await db
    .select({ player: users.player, settings: users.settings })
    .from(users)
    .where(eq(users.id, id));
  return row ?? { player: null, settings: {} as DiscordSettings };
}

export async function createCode(user: User, token: string, locale: Locale) {
  const code = newCode();
  const row = {
    code,
    name: user.username,
    avatar: user.avatar,
    token,
    locale,
    expires: Date.now() + LIFETIME,
  };
  await db.delete(codes).where(lt(codes.expires, Date.now()));
  await db
    .insert(codes)
    .values({ ...row, discord: user.id })
    .onConflictDoUpdate({ target: codes.discord, set: row });
  return code;
}

const live = (typed: string) =>
  and(
    eq(codes.code, typed.toUpperCase().replace(/[^0-9A-Z]/g, "")),
    gte(codes.expires, Date.now()),
  );

export async function codeOf(typed: string) {
  const [row] = await db
    .select({ id: codes.discord, name: codes.name, avatar: codes.avatar })
    .from(codes)
    .where(live(typed));
  return row;
}

// a profile is linked to one Discord account: approving another moves the link
export async function approve(key: Uint8Array, typed: string) {
  const code = await db.transaction(async (tx) => {
    const [row] = await tx.delete(codes).where(live(typed)).returning();
    if (!row) return undefined;
    await tx.update(users).set({ player: null, linked: null }).where(eq(users.player, key));
    await tx
      .insert(users)
      .values({ id: row.discord, player: key, name: row.name, settings: {}, linked: Date.now() })
      .onConflictDoUpdate({
        target: users.id,
        set: { player: key, name: row.name, linked: Date.now() },
      });
    return row;
  });
  if (!code) return undefined;
  const profile = (await player(key))!;
  // the command's answer can be edited for 15 minutes, the code lives 10
  edit(
    { application_id: config.discord_app!, token: code.token },
    { content: messagesOf(code.locale).discord.say.linked(tagOf(profile)) },
  ).catch((error) => log.warn("discord.edit.failed", { command: "link", error }));
  return { name: code.name };
}

export async function linkedTo(key: Uint8Array) {
  const [row] = await db.select({ name: users.name }).from(users).where(eq(users.player, key));
  return row?.name ?? null;
}

export async function unlink(id: string, forget: boolean) {
  if (forget) await db.delete(users).where(eq(users.id, id));
  else
    await db.transaction(async (tx) => {
      await tx.update(users).set({ player: null, linked: null }).where(eq(users.id, id));
      await tx.delete(guilds).where(eq(guilds.discord, id));
    });
}

export async function unlinkProfile(key: Uint8Array) {
  const [row] = await db.select({ id: users.id }).from(users).where(eq(users.player, key));
  if (row) await unlink(row.id, false);
}

export async function saveSettings(id: string, name: string, settings: DiscordSettings) {
  await db
    .insert(users)
    .values({ id, name, settings })
    .onConflictDoUpdate({ target: users.id, set: { name, settings } });
}

// written once a day at most per server, which is all its leaderboard needs
export async function seenIn(guild: string, id: string) {
  const now = Date.now();
  await db
    .insert(guilds)
    .values({ guild, discord: id, seen: now })
    .onConflictDoUpdate({
      target: [guilds.guild, guilds.discord],
      set: { seen: now },
      setWhere: lt(guilds.seen, now - DAY),
    });
}
