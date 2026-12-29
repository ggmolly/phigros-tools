import { createServerFn } from "@tanstack/react-start";
import { api, type PlayerName } from "./plays";

export type PunishmentKind = "shadow" | "ban";
// what admins give on the Discord server (bot/moderation.ts), a warning is only shown to them
export type DiscordKind = "warning" | "timeout" | "ban";
export type PunishmentState = "active" | "expired" | "lifted";

export const DAY = 86_400_000;
export const PERMANENT_DAYS = 36_500;
// the stripe of a banned profile's link previews, and --banned in base.css
export const BANNED = "#e5484d";

// ten years or more is shown as permanent
export const permanent = (p: { created: number; expires: number }) =>
  p.expires - p.created >= 3650 * DAY;

export const stateOf = (
  p: { expires: number; lifted: number | null },
  now = Date.now(),
): PunishmentState => (p.lifted ? "lifted" : p.expires <= now ? "expired" : "active");

// what a profile page shows of a running ban
export interface Ban {
  message: string;
  created: number;
  expires: number;
}

export const PLACES = ["game", "discord"] as const;

// a player's ban from phigros.tools, or what a user of the Discord server got there with their username then
export type PublicPunishment = Ban & { id: number; kind: DiscordKind; state: PunishmentState } & (
    | { on: "game"; player: PlayerName }
    | { on: "discord"; name: string }
  );

export const PUNISHMENTS_PATH = "/api/punishments";

export const getPunishments = createServerFn({ method: "GET" }).handler(() =>
  api<PublicPunishment[]>(PUNISHMENTS_PATH),
);
