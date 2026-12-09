import type { Client, GuildChannel } from "discord.js";
import type { Totals } from "../src/bot";
import { config } from "./config";
import { ask } from "./site";

// the totals shown as the names of channels or categories: read from the site when the bot starts (it restarts when
// the broker is lost, the only way a count is missed), then moved by what it tells
const totals: Totals = { players: 0, notes: 0, seconds: 0 };
const RENAMED = 360_000; // Discord lets a channel be renamed twice in 10 minutes
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const whole = (value: number) => Math.round(value).toLocaleString("en-US");

let shown: (() => void) | undefined;
let renamed = 0;
let soon: ReturnType<typeof setTimeout> | undefined;

// a count heard before the first read only moves the totals, the first read shows them
function rename() {
  if (!shown || soon) return;
  soon = setTimeout(
    () => {
      soon = undefined;
      renamed = Date.now();
      shown!();
    },
    Math.max(0, renamed + RENAMED - Date.now()),
  );
}

export function counted(moved: Totals) {
  for (const stat of Object.keys(totals) as (keyof Totals)[]) totals[stat] += moved[stat];
  rename();
}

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

// waits for the first read, as no total is worth showing before. `failed` hears of a rename that didn't work,
// which is tried again at the next count
export async function showStats(client: Client, failed: (error: unknown) => void) {
  Object.assign(totals, await ask("stats"));
  shown = () => void show(client).catch(failed);
  rename();
}
