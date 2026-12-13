import { createHmac } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { today } from "../cache";
import { config } from "../config";
import { db } from "../db";
import { KEPT } from "../events";
import { log } from "../log";
import { discord_uses } from "../schema";
import type { Interaction } from "./discord";
import type { Asked } from "./index";

const PLACES = ["server", "dm", "group"] as const;

// as a visitor's: changes every day, so nobody is followed from one day to the next
const hashOf = (day: string, id: string) =>
  createHmac("sha256", config.hash_secret)
    .update(`${day}:discord:${id}`)
    .digest("hex")
    .slice(0, 16);

export function addUse(interaction: Interaction, asked: Asked, outcome: string, took: number) {
  const on = today();
  db.insert(discord_uses)
    .values({
      ts: Date.now(),
      day: on,
      command: asked.command,
      user: hashOf(on, asked.user.id),
      server: asked.guild ? hashOf(on, asked.guild) : null,
      place: PLACES[interaction.context ?? 0]!,
      install: interaction.authorizing_integration_owners?.["0"] ? "server" : "user",
      linked: !!asked.link.player,
      outcome,
      took,
    })
    .catch((error) => log.warn("discord.use.failed", { error }));
}

export const expireUses = () =>
  db.delete(discord_uses).where(lt(discord_uses.day, sql`${today()}::date - ${KEPT}::int`));
