import { request, type Signer } from "./phigrospp";
import type { PlayerName } from "./plays";

// /api/friendships and /api/challenges: see the wiki's Friends.md

// a friend or a request, only a friend who shows online says what they play
export interface Friendship {
  player: PlayerName;
  state: "friend" | "incoming" | "outgoing";
  online: boolean;
  playing: { id: string; level: string; title?: string } | null;
}

// the GET routes of a signed-in browser, the games sign a POST to them
export const FRIENDSHIPS_PATH = "/api/friendships";
export const CHALLENGES_PATH = "/api/challenges";

const friendships = (signer: Signer, method: string, player: string) =>
  request<Friendship[]>(signer, method, FRIENDSHIPS_PATH, player);

// `player` is an id, or a name#0042 as typed
export const addFriend = (signer: Signer, player: string) => friendships(signer, "PUT", player);
export const removeFriend = (signer: Signer, id: string) => friendships(signer, "DELETE", id);

export interface Challenge {
  player: PlayerName;
  sent: boolean;
  song: string;
  level: string;
  mods: number;
  seed: number;
  score: number;
  replay: string;
  // a fan chart's: the sha512 of its file and its title, once phigros.tools knows it
  file: string | null;
  title: string | null;
  verified: boolean;
  expires: number;
}
