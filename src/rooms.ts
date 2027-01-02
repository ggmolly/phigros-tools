import { createServerFn } from "@tanstack/react-start";
import { catalogSong, constantOf } from "./catalog";
import { multiplierOf } from "./coo";
import { game } from "./game";
import { chartRks } from "./metrics";
import { api, type Page, type PlayerName } from "./plays";
import { type StartedTournament, TOURNAMENTS_PATH } from "./tournaments";

export const ROOM_PLAYERS = 8;
export const DUEL_PLAYERS = 2;

// each player plays the level and modifiers it was added with until they pick their own
// `entry` tells the room's charts apart, `id` is the game's song id
// a fan chart comes with the sha512 of its file and its title, its `song` is `<site>-<its id there>`
export interface RoomChart {
  song: string;
  id: string;
  level: string;
  mods: number;
  file?: string;
  title?: string;
  entry: number;
  by: string;
}

interface RoomResult {
  score: number;
  accuracy: number;
  maxcombo: number;
  perfect: number;
  good: number;
  bad: number;
  miss: number;
}

export interface MatchPlay extends RoomResult {
  player: PlayerName;
  rank: number;
  total: number;
  level: string;
  mods: number;
  // whether the player's stream gives this result, null until judged
  verified?: boolean | null;
  replay?: string | null;
}

export interface Match {
  id: number;
  song: string;
  level: string;
  mods: number;
  date: number;
  plays: MatchPlay[];
}

export interface RoomPlayer {
  player: PlayerName;
  ready: boolean;
  level: string;
  mods: number;
  // whether their game has the chart unlocked at that level, else they sit the match out
  able: boolean;
  downloading?: boolean;
  // their connection is down, their place waits for them
  away?: boolean;
  // ms it still waits for, a 1v1's match is lost after
  back?: number;
  // spectators don't play nor count among the room's players
  watching: boolean;
  playing: boolean;
  score: number;
  accuracy: number;
  combo: number;
}

type Ranked = Pick<RoomPlayer, "level" | "mods" | "score" | "accuracy">;

// best first, as the game ranks a room (its mods/multiplayer/init.lua): by RKS, then by accuracy (all there is on a
// fan chart or under 70%), both times the modifiers' multiplier, then by score
export function byRank(song: string) {
  const known = catalogSong(song);
  const keys = ({ level, mods, score, accuracy }: Ranked) => {
    const constant = (known && constantOf(known, level)) ?? 0;
    return [chartRks(accuracy, constant), accuracy, score].map((key) => key * multiplierOf(mods));
  };
  return (a: Ranked, b: Ranked) => {
    const theirs = keys(a);
    return keys(b).reduce((order, key, index) => order || key - theirs[index]!, 0);
  };
}

// constants are whole tenths, 158 for 15.8
export type DuelRange = [number, number];
export type DuelSongs = 3 | 5;
// `random`: the songs drawn are the ones played, without picks and bans
export interface DuelSettings {
  range: DuelRange;
  songs: DuelSongs;
  random?: boolean;
}
export const DUEL_RANGE: DuelRange = [10, 200];
export const validRange = ([low, high]: DuelRange) =>
  Number.isInteger(low) &&
  Number.isInteger(high) &&
  DUEL_RANGE[0] <= low &&
  low <= high &&
  high <= DUEL_RANGE[1];
export const rangeText = ([low, high]: DuelRange) =>
  `${(low / 10).toFixed(1)}-${(high / 10).toFixed(1)}`;

export type DuelPhase = "waiting" | "choosing" | "ready" | "playing" | "settling";
export type DuelWhy = "acc" | "score" | "tiebreak" | "left" | "staff";

export interface DuelCard {
  entry: number;
  song: string;
  id: string;
  level: "IN" | "AT";
  constant: number;
  state: "open" | "pick" | "ban" | "decider";
  by?: string;
  random?: true;
}

// `zero`: its player left the song, scored as 0%
export interface DuelPlay {
  accuracy: number;
  score: number;
  zero?: true;
}

export interface DuelRound {
  entry: number;
  tiebreak?: true;
  // by player id
  plays: Record<string, DuelPlay>;
}

// the tournament's match a 1v1 room is for. `size` is how many players its round has
export interface DuelBracket {
  tournament: string;
  name: string;
  round: number;
  slot: number;
  size: number;
  third?: true;
}

// a 1v1 room's match, the last one once over (server/duel.ts). players are their ids but in `players`
export interface DuelView extends DuelSettings {
  phase: DuelPhase;
  // ms before the phase's time is up
  left?: number;
  // ms before the coin telling who goes first has landed, when the first turn begins
  flip?: number;
  // whose unlocked charts the server has
  told: string[];
  // while waiting, how many songs both have in the range, and how many a match draws
  common: number;
  needs: number;
  // who won the flip comes first
  players?: [PlayerName, PlayerName];
  steps: { by: string; kind: "pick" | "ban" }[];
  turn: number;
  cards: DuelCard[];
  rounds: DuelRound[];
  round: number;
  totals: Record<string, number>;
  // who says what a song the other left counts for
  asked?: string;
  // a player, or "draw"
  winner?: string;
  why?: DuelWhy;
  bracket?: DuelBracket;
  // the ids of who removes the spectators of a bracket's room
  staff?: string[];
}

// the site only sees rooms without a password
export interface RoomView {
  id: string;
  name: string;
  locked: boolean;
  host: string;
  playing: boolean;
  chart: RoomChart | null;
  queue: RoomChart[];
  // a tournament's match only lists its first spectators, and a game itself
  players: RoomPlayer[];
  // the browsers watching, and the spectators not listed
  watchers: number;
  last: Match | null;
  duel?: DuelView;
}

// a room with a password says nothing of what it plays
export interface RoomSummary {
  id: string;
  name: string;
  locked: boolean;
  playing: boolean;
  players: number;
  chart: RoomChart | null;
  duel?: DuelSettings & { bracket?: DuelBracket };
}

export interface Standing {
  player: PlayerName;
  wins: number;
  matches: number;
  total: number;
}

// `open` while players are in it, `room` only without a password, `bracket` of a tournament's match, over too
export interface RoomPage {
  id: string;
  name: string;
  open: RoomSummary | null;
  room: RoomView | null;
  matches: Match[];
  standings: Standing[];
  bracket?: DuelBracket;
}

export interface PlayedRoom {
  id: string;
  name: string;
  last: number;
  matches: number;
  players: PlayerName[];
  songs: string[];
}

export const roomSize = (room: { duel?: object }) => (room.duel ? DUEL_PLAYERS : ROOM_PLAYERS);

export const roomLink = (id: string) => `phigrospp://room/${id}`;

/** `file` is the sha512 of a fan chart's file, which a game without it offers to download */
export function playLink(song: string, level: string, mods = 0, seed = 0, file?: string) {
  const query = [mods && `mods=${mods}&seed=${seed}`, file && `file=${file}`].filter(Boolean);
  return `phigrospp://play/${encodeURIComponent(song)}/${level}${query.length ? `?${query.join("&")}` : ""}`;
}

export const replayLink = (sha256: string) => `phigrospp://replay/${sha256}`;

export const ROOMS_PATH = "/api/rooms";
export const PLAYED_ROOMS_PATH = "/api/rooms/past";
export const roomPath = (id: string) => `/api/rooms/${encodeURIComponent(id)}`;

export const fetchPlayedRooms = (offset: number): Promise<Page<PlayedRoom>> =>
  fetch(`${PLAYED_ROOMS_PATH}?offset=${offset}`).then((response) => response.json());

export const getRooms = createServerFn({ method: "GET" }).handler(async () => {
  const [open, played, tournaments] = await Promise.all([
    api<RoomSummary[]>(ROOMS_PATH),
    api<Page<PlayedRoom>>(PLAYED_ROOMS_PATH),
    api<StartedTournament[]>(TOURNAMENTS_PATH),
  ]);
  return {
    open: open ?? [],
    played: played ?? { items: [], more: false },
    tournaments: tournaments ?? [],
  };
});

export const getRoom = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const page = await api<RoomPage>(roomPath(id));
    const song = page?.room?.chart?.song ?? page?.matches[0]?.song;
    return page && { ...page, themeColor: song && game().accents![song] };
  });
