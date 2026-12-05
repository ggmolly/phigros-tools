import type { RoomSummary } from "./rooms";

/*
 * What phigros.tools and its Discord bot (bot/) say to each other, each signing with its own key (src/signing.ts).
 * The bot asks the site by name (`POST /api/bot/<what>`, server/bot.ts), a request signed like the game's with a
 * nonce in its JSON, and the site seals its answer with that nonce. The site tells the bot what to post and what
 * moved the totals through the broker (server/queue.ts), sealed too, with who sent it and when.
 */
export const ANSWERED = "phigros.tools answer v1\0";
export const TOLD = "phigros.tools bot v1\0";

/** What the stats channels show: the players with an RKS, the notes hit and the time played in the songs finished. */
export interface Totals {
  players: number;
  notes: number;
  seconds: number;
}

/** Where an error happened, as told: the build, browser and device of a page, what ran the game's Lua. */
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

/**
 * A verified replay that took a better place in a chart's top 10, a release note with what a post shows of it, or an
 * error /admin hasn't seen before (or back after a fix) for the admins.
 */
export type Post =
  | {
      t: "rank";
      sha256: string;
      song: string;
      level: string;
      title: string;
      constant: number;
      /** The player as name#number. */
      player: string;
      rank: number;
      /** Their place before it, if they had one. */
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
      /** Its headings, and the files of its first images under /releases/. */
      sections: string[];
      posters: string[];
    }
  | {
      t: "error";
      source: "page" | "game";
      kind: string;
      message: string;
      stack: string;
      /** The version it was said fixed in, when it's back. */
      fixed?: string;
      place: ErrorPlace;
      date: number;
    };

/** What the broker carries to the bot: `from` is the process that sent it, whose `time` only goes forward. */
export type Told = (Post | ({ t: "count" } & Totals)) & { from: string; time: number };

type Named = { id: string; name: string };

/** What the bot asks by name: what it sends, and what it's answered. */
export interface Asked {
  stats: [object, Totals];
  /** The listed players matching a name or name#number, and the songs matching a title or artist. */
  players: [{ q: string }, Named[]];
  songs: [{ q: string }, Named[]];
  player: [{ id: string }, (Named & { rks: number; rank: number | null }) | null];
  chart: [
    { song: string; level: string },
    { title: string; constant: number; plays: number } | null,
  ];
  rooms: [object, RoomSummary[]];
}
