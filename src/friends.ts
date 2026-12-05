import { request, type Signer } from "./phigrospp";
import type { PlayerName } from "./plays";

/**
 * The friends of the Phigros++ profile a browser is signed in to (server/friends.ts): the same list as the game's,
 * through requests signed by the browser's key. `POST /api/friendships` lists them, `PUT` asks a player or accepts
 * their request, `DELETE` ends a friendship, declines a request or takes one back. Each answers the list as it is then.
 * `POST /api/challenges` lists the challenges still open between the profile and its friends (server/challenges.ts).
 */

/** A friend, or a request to or from a player. Only a friend who shows online says so, and what they play. */
export interface Friendship {
  player: PlayerName;
  state: "friend" | "incoming" | "outgoing";
  online: boolean;
  /** The game's id of the song they play and its level. */
  playing: { id: string; level: string } | null;
}

const friendships = (signer: Signer, method: string, player = "") =>
  request<Friendship[]>(signer, method, "/api/friendships", player);

export const listFriends = (signer: Signer) => friendships(signer, "POST");
/** `player` is an id, or a name#0042 as typed. */
export const addFriend = (signer: Signer, player: string) => friendships(signer, "PUT", player);
export const removeFriend = (signer: Signer, id: string) => friendships(signer, "DELETE", id);

/** A challenge still open: one of a player's replays a friend is to beat, sent by the profile or to it. */
export interface Challenge {
  /** The friend challenged, or who challenged the profile. */
  player: PlayerName;
  sent: boolean;
  song: string;
  level: string;
  mods: number;
  score: number;
  /** The challenge's replay, verified once a received one shows. */
  replay: string;
  verified: boolean;
  expires: number;
}

export const listChallenges = (signer: Signer) =>
  request<Challenge[]>(signer, "POST", "/api/challenges", "");
