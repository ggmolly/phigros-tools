import type { DiscordKind, PunishmentKind } from "./punishments";
import type { Kind, Stage } from "./roadmap";

// what the site and its Discord bot say to each other, see the README's Discord bot section
// the bot's request carries a nonce in its JSON, and the site seals its answer with it
export const ANSWERED = "phigros.tools answer v1\0";
export const TOLD = "phigros.tools bot v1\0";

// `time` is played in the songs finished
export interface Totals {
  players: number;
  notes: number;
  seconds: number;
}

export type ErrorPlace = Partial<
  Record<
    | "path"
    | "build"
    | "browser"
    | "device"
    | "phigrospp"
    | "app"
    | "game"
    | "os"
    | "language"
    | "screen"
    | "song"
    | "installed"
    | "country"
    | "player",
    string
  >
>;

// an error is posted when /admin hasn't seen it before, or when it's back after a fix
// a player is posted when they first register, unless they're unlisted
export type Post =
  | {
      t: "rank";
      sha256: string;
      song: string;
      level: string;
      title: string;
      constant: number;
      // name#number
      player: string;
      rank: number;
      was?: number;
      score: number;
      accuracy: number;
      date: number;
    }
  | {
      t: "release";
      slug: string;
      title: string;
      summary: string;
      phigrospp?: string;
      installer?: true;
      sections: string[];
      posters: string[];
    }
  // a beta of Phigros++, which has no note
  | { t: "beta"; version: string }
  | {
      t: "error";
      source: "page" | "game";
      // names it in its buttons: the start of the sha256 of its shaped message (server/discord.ts)
      id: string;
      kind: string;
      message: string;
      stack: string;
      // the version it was said fixed in, when it's back
      fixed?: string;
      place: ErrorPlace;
      date: number;
    }
  | {
      t: "player";
      id: string;
      // name#number
      player: string;
      date: number;
    }
  // an admin punished a player, posted in the bans channel. player and by are name#number
  | {
      t: "punishment";
      id: string;
      player: string;
      by: string;
      kind: PunishmentKind;
      message: string;
      expires: number;
      permanent: boolean;
      noSync: boolean;
      devices: boolean;
      date: number;
    }
  // posted on the site by the profile `player`, named `name` then: the bot opens its thread
  | { t: "idea"; kind: Kind; title: string; body: string; player: string; name: string }
  // an admin moved an idea on the site: its thread gets the stage's tag
  | { t: "stage"; id: string; stage: Stage }
  // an admin deleted a thread on the site, or the `message` under it: the bot deletes it on Discord
  | { t: "erase"; id: string; message?: string };

// a thread of the roadmap's forums as it is now, with every message under it but the bot's own
// its first message is gone once deleted. its poster is a Discord user, or the profile the bot opened it for
export interface Thread {
  id: string;
  kind: Kind;
  title: string;
  url: string;
  stage: Stage;
  starter: {
    body: string;
    created: number;
    by: { discord: string; name: string } | { player: string };
  } | null;
  replies: {
    id: string;
    discord: string;
    name: string;
    body: string;
    at: number;
    edited: number | null;
  }[];
}

// [what the bot sends, what it's answered]
export interface Asked {
  stats: [object, Totals];
  mark: [
    { source: string; id: string; state: "" | "read" | "fixed"; version: string; by: string },
    { version: string },
  ];
  // `reply` is the bot's message under the thread once it has one, `moved` says its stage changed
  idea: [Thread, { reply: string | null; moved: boolean }];
  replied: [{ id: string; reply: string }, null];
  // the threads the site has, and one that's gone from Discord
  ideas: [object, string[]];
  gone: [{ id: string }, null];
  // an admin punished someone on Discord, `until` null for a ban. answered with how many times they were before
  punished: [
    {
      discord: string;
      name: string;
      kind: DiscordKind;
      message: string;
      until: number | null;
      by: string;
    },
    { before: number },
  ];
  // the timeouts and bans the site shows as running, and one that ended early on Discord
  running: [object, { id: number; discord: string; kind: DiscordKind }[]];
  lifted: [{ id: number }, null];
}
