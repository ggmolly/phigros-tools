import type { Client, GuildChannel } from "discord.js";
import type { Totals } from "../src/bot";
import { config } from "./config";
import { ask } from "./site";

// the totals shown as the names of channels or categories: read from the site, then moved by what it tells
const totals: Totals = { players: 0, notes: 0, seconds: 0 };
const RENAMED = 360_000; // Discord lets a channel be renamed twice in 10 minutes
const READ = 3_600_000; // the totals are read again, which mends a count that was lost
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const whole = (value: number) => Math.round(value).toLocaleString("en-US");

export function counted(moved: Totals) {
  for (const stat of Object.keys(totals) as (keyof Totals)[]) totals[stat] += moved[stat];
}

const read = async () => void Object.assign(totals, await ask("stats"));

async function show(client: Client) {
  const names = {
    [config.PLAYERS_CHANNEL]: `Players: ${whole(totals.players)}`,
    [config.NOTES_CHANNEL]: `Notes hit: ${compact.format(totals.notes)}`,
    [config.HOURS_CHANNEL]: `Hours played: ${whole(totals.seconds / 3600)}`,
  };
  for (const [id, name] of Object.entries(names)) {
    const channel = (await client.channels.fetch(id)) as GuildChannel;
    if (channel.name !== name) await channel.setName(name);
  }
}

/**
 * Shows the totals from now on. It waits for the first read, as no total is worth showing before. `failed` hears of a
 * later read or of a rename that didn't work, tried again at the next.
 */
export async function showStats(client: Client, failed: (error: unknown) => void) {
  await read();
  const shown = () => show(client).catch(failed);
  void shown();
  setInterval(() => read().catch(failed), READ);
  setInterval(shown, RENAMED);
}
