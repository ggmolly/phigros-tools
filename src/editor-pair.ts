/**
 * What the chart editor's windows and the game share to pair and stay in sync (server/editor.ts, which says how):
 * the limits both ends keep to, and the desk the server tells each of them.
 */

/** What both ends sign the server's nonce after, as the key signs requests, replays, rooms and friends too. */
export const DOMAIN = "phigros.tools editor v1\0";
/** The letters a profile's editor windows are told apart by, so how many it may have open. */
export const TAGS = "ABCDEFGH";
export const WINDOWS = TAGS.length;
/** How long a PIN works and how many wrong ones the window asked may type. */
export const PIN_LIFE = 120_000;
export const PIN_TRIES = 3;
/** How long a pair survives a dropped end. */
export const AWAY = 300_000;
/** The song's audio travels in parts of at most `PART` bytes, `BURST` of them after each request, `MAX_AUDIO` in all. */
export const PART = 32_768;
export const BURST = 8;
export const MAX_AUDIO = 8 << 20;
/** The longest message, in characters of JSON: an op that can't be cut, as a chart's block areas, must fit. */
export const MAX_MESSAGE = 1 << 20;
/** What a profile may relay an hour, text and binary: past it, its pair ends and none is made until the hour ends. */
export const BUDGET = 32 << 20;

/** The codes of `{ t: "error", code }`. */
export type EditorError =
  | "auth"
  | "no-profile"
  | "full"
  | "elsewhere"
  | "pin"
  | "tries"
  | "expired"
  | "slow"
  | "budget";

/** What the desk shows of the game and of each window. */
export interface DeskSeat {
  name: string;
  ip: string;
  country: string | null;
}

export interface DeskWindow extends DeskSeat {
  tag: string;
  /** Its address is the game's (the same /64 for IPv6). */
  near: boolean;
}

/**
 * The profile's game and windows as one of them sees them. `you` is the receiver's own tag, "game" for the game.
 * `asked` is the window asked to type the PIN and the tries it has left, `paired` the tag of the window paired with the
 * game. `linked` is 0 while an end of the pair is away, otherwise a number that changes each time both are connected
 * again.
 */
export interface Desk {
  you: string;
  game: DeskSeat | null;
  windows: DeskWindow[];
  asked: { window: string; tries: number } | null;
  paired: string | null;
  linked: number;
}
