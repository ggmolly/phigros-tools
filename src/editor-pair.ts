// limits and shapes shared by the editor's windows, the game and server/editor.ts, see the wiki's Editor.md

export const DOMAIN = "phigros.tools editor v1\0";
// one letter per window, so also how many a profile may have open
export const TAGS = "ABCDEFGH";
export const WINDOWS = TAGS.length;
export const PIN_LIFE = 120_000;
export const PIN_TRIES = 3;
export const AWAY = 300_000;
// audio parts are sent `BURST` at a time after each request
export const PART = 32_768;
export const BURST = 8;
export const MAX_AUDIO = 8 << 20;
// in characters of JSON: an op that can't be cut, like a chart's block areas, must fit
export const MAX_MESSAGE = 1 << 20;
// bytes a profile may relay an hour, past it the pair ends and none is made until the hour ends
export const BUDGET = 32 << 20;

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

export interface DeskSeat {
  name: string;
  ip: string;
  country: string | null;
}

export interface DeskWindow extends DeskSeat {
  tag: string;
  // same address as the game, the same /64 for IPv6
  near: boolean;
}

// `asked` is the window asked for the PIN and its tries left. `linked` is 0 while an end is away, else a number
// that changes each time both are connected again
export interface Desk {
  you: string;
  game: DeskSeat | null;
  windows: DeskWindow[];
  asked: { window: string; tries: number } | null;
  paired: string | null;
  linked: number;
}
