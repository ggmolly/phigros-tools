import type { RoomSummary } from "./rooms";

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
    };

// `from` is the sending process, whose `time` only goes forward
export type Told = (Post | ({ t: "count" } & Totals)) & { from: string; time: number };

type Named = { id: string; name: string };

// [what the bot sends, what it's answered]
export interface Asked {
  stats: [object, Totals];
  players: [{ q: string }, Named[]];
  songs: [{ q: string }, Named[]];
  player: [{ id: string }, (Named & { rks: number; rank: number | null }) | null];
  chart: [
    { song: string; level: string },
    { title: string; constant: number; plays: number } | null,
  ];
  rooms: [object, RoomSummary[]];
  mark: [
    { source: string; id: string; state: "" | "read" | "fixed"; version: string; by: string },
    { version: string },
  ];
}
