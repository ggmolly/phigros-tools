import { createServerFn } from "@tanstack/react-start";
import { catalogSong, constantOf } from "./catalog";
import { multiplierOf } from "./coo";
import { game } from "./game";
import { chartRks } from "./metrics";
import { api, type Page, type PlayerName } from "./plays";

export const ROOM_PLAYERS = 8;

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

// the site only sees rooms without a password
export interface RoomView {
  id: string;
  name: string;
  locked: boolean;
  host: string;
  playing: boolean;
  chart: RoomChart | null;
  queue: RoomChart[];
  players: RoomPlayer[];
  watchers: number;
  last: Match | null;
}

// a room with a password says nothing of what it plays
export interface RoomSummary {
  id: string;
  name: string;
  locked: boolean;
  playing: boolean;
  players: number;
  chart: RoomChart | null;
}

export interface Standing {
  player: PlayerName;
  wins: number;
  matches: number;
  total: number;
}

// `open` while players are in it, `room` only without a password
export interface RoomPage {
  id: string;
  name: string;
  open: RoomSummary | null;
  room: RoomView | null;
  matches: Match[];
  standings: Standing[];
}

export interface PlayedRoom {
  id: string;
  name: string;
  last: number;
  matches: number;
  players: PlayerName[];
  songs: string[];
}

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
  const [open, played] = await Promise.all([
    api<RoomSummary[]>(ROOMS_PATH),
    api<Page<PlayedRoom>>(PLAYED_ROOMS_PATH),
  ]);
  return { open: open ?? [], played: played ?? { items: [], more: false } };
});

export const getRoom = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const page = await api<RoomPage>(roomPath(id));
    const song = page?.room?.chart?.song ?? page?.matches[0]?.song;
    return page && { ...page, themeColor: song && game().accents![song] };
  });
