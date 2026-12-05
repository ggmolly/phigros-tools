import { createServerFn } from "@tanstack/react-start";
import { game } from "./game";
import { api, type Page, type PlayerName } from "./plays";

/**
 * Multiplayer rooms of Phigros++ (server/rooms.ts): players of a room play the chart its host picks at the same time.
 * `GET /api/rooms` lists the open ones, `GET /api/rooms/<id>` is a room with the matches it played.
 */

export const ROOM_PLAYERS = 8;

/**
 * A chart a room plays: the catalog's song id, the game's own (`id`), and the level and modifiers (their bits) it was
 * added with, which each player plays it with until they pick their own. `entry` tells the room's charts apart, `by`
 * is the id of the player who added it.
 */
export interface RoomChart {
  song: string;
  id: string;
  level: string;
  mods: number;
  entry: number;
  by: string;
}

/** What a play gave once its song ended. */
export interface RoomResult {
  score: number;
  accuracy: number;
  maxcombo: number;
  perfect: number;
  good: number;
  bad: number;
  miss: number;
}

/**
 * A play's place in its match, by the total its modifiers give the score then by accuracy, and the level and
 * modifiers its player picked.
 */
export interface MatchPlay extends RoomResult {
  player: PlayerName;
  rank: number;
  total: number;
  level: string;
  mods: number;
  /** Whether what the player streamed gives this result, null until judged and for a match being played. */
  verified?: boolean | null;
  /** The verified replay of this result, when its player uploaded one. */
  replay?: string | null;
}

/** A chart a room played, with every player who finished it, best first. */
export interface Match {
  id: number;
  song: string;
  level: string;
  mods: number;
  /** When it ended, in ms. */
  date: number;
  plays: MatchPlay[];
}

export interface RoomPlayer {
  player: PlayerName;
  ready: boolean;
  /** The level and modifiers they play the room's chart with. */
  level: string;
  mods: number;
  /** Whether their game has the room's chart unlocked at that level: one who doesn't sits the match out. */
  able: boolean;
  /** Spectating: they don't play, nor count among the room's players. */
  watching: boolean;
  /** In the match being played, with their score so far. */
  playing: boolean;
  score: number;
  accuracy: number;
  combo: number;
}

/** A room as its players see it, and the site when it has no password. */
export interface RoomView {
  id: string;
  name: string;
  locked: boolean;
  /** The id of the player who picks the chart and starts. */
  host: string;
  playing: boolean;
  /** The chart it's on, and the ones its players queued after it. */
  chart: RoomChart | null;
  queue: RoomChart[];
  players: RoomPlayer[];
  /** How many browsers watch it. */
  watchers: number;
  /** The match it played last, null before any. */
  last: Match | null;
}

/** An open room in the list. One with a password says nothing of what it plays. */
export interface RoomSummary {
  id: string;
  name: string;
  locked: boolean;
  playing: boolean;
  players: number;
  chart: RoomChart | null;
}

/** A player's results over a room's matches. */
export interface Standing {
  player: PlayerName;
  wins: number;
  matches: number;
  total: number;
}

/** A room's page: `open` while players are in it, `room` when it has no password, and the matches it played. */
export interface RoomPage {
  id: string;
  name: string;
  open: RoomSummary | null;
  room: RoomView | null;
  matches: Match[];
  standings: Standing[];
}

/** A room that played, in the list of rooms: its songs from the one it played last. */
export interface PlayedRoom {
  id: string;
  name: string;
  /** When its last match ended, in ms. */
  last: number;
  matches: number;
  players: PlayerName[];
  songs: string[];
}

/** The link that opens Phigros++ in a room. */
export const roomLink = (id: string) => `phigrospp://room/${id}`;

/** The link that starts a chart in Phigros++, with modifiers (their bits) and the seed shuffling them. */
export const playLink = (song: string, level: string, mods = 0, seed = 0) =>
  `phigrospp://play/${encodeURIComponent(song)}/${level}${mods ? `?mods=${mods}&seed=${seed}` : ""}`;

/** The link that watches a replay of phigros.tools in Phigros++. */
export const replayLink = (sha256: string) => `phigrospp://replay/${sha256}`;

/** The rooms that played, after the first `offset` of them. */
export const fetchPlayedRooms = (offset: number): Promise<Page<PlayedRoom>> =>
  fetch(`/api/rooms/past?offset=${offset}`).then((response) => response.json());

/** The open rooms, and the first rooms that played. */
export const getRooms = createServerFn({ method: "GET" }).handler(async () => {
  const [open, played] = await Promise.all([
    api<RoomSummary[]>("/api/rooms"),
    api<Page<PlayedRoom>>("/api/rooms/past"),
  ]);
  return { open: open ?? [], played: played ?? { items: [], more: false } };
});

/** A room with the colour of the song it plays or played last, null for an unknown id. */
export const getRoom = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const page = await api<RoomPage>(`/api/rooms/${encodeURIComponent(id)}`);
    const song = page?.room?.chart?.song ?? page?.matches[0]?.song;
    return page && { ...page, themeColor: song && game().accents![song] };
  });
