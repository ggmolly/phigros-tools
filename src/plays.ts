import { createServerFn } from "@tanstack/react-start";
import { serverFetch } from "nitro/app";
import type { Tally } from "./coo";
import type { FanChart, FanPlayed } from "./fancharts";
import { game } from "./game";
import type { Role } from "./roles";

export interface PlayerName {
  id: string;
  name: string;
  number: number;
  // "" for the game's default
  avatar: string;
}

export const tagNumber = (number: number) => String(number).padStart(4, "0");

export const tagOf = ({ name, number }: PlayerName) => `${name}#${tagNumber(number)}`;

// imported: sent by the player's game without a replay. declared: typed on the site, only their own page lists it
// and it counts for nothing. outdated: verified, played before the rules changed and judged again with the new ones
export type PlayStatus = "verified" | "outdated" | "imported" | "declared";

// a best's status from its replay's row, imported without one
export const statusOf = (status: string | null, outdated: boolean | null) =>
  (outdated ? "outdated" : (status ?? "imported")) as PlayStatus;

// 0: verified and imported. 1: verified only. 2: each player's best verified replay per set of modifiers, by total
export type Board = 0 | 1 | 2;

export interface Modded {
  score: number;
  mods: number;
  total: number;
}

interface Played extends Modded {
  accuracy: number;
  timing: number | null;
  fc: boolean;
  date: number | null;
  replay: string | null;
}

export interface Play extends Played {
  id: string;
  rank: number;
  player: PlayerName;
  status: PlayStatus;
}

export interface ReplayInfo
  extends Modded,
    Pick<Tally, "maxcombo" | "perfect" | "good" | "bad" | "miss"> {
  player: PlayerName;
  song: string;
  level: string;
  // its file in chart-data (`chartOf` in server/game.ts), mostly its level
  chart: string;
  // of a fan chart's replay, whose `song` is its id in the game ("<site>-<id>")
  fan?: FanPlayed;
  status: "pending" | "verified" | "outdated" | "unverified";
  date: number;
  accuracy: number;
  // null until the worker judged it
  timing: number | null;
  fc: boolean;
  phigrospp: string;
  // the mods dressing the game (ReplayHeader.skin in src/pigeon.ts)
  skin: string;
}

export interface ChartPlays {
  count: number;
  plays: Play[];
}

interface PlayerRank {
  rank: number;
  player: PlayerName;
  rks: number;
  points: number;
  // only admins see players hidden from the leaderboards
  unlisted?: true;
}

export interface PlayerRanking {
  count: number;
  players: PlayerRank[];
}

export interface ChartCount {
  song: string;
  level: string;
  count: number;
}

// `fan` for a fan chart's, whose `song` is its id in the game ("<site>-<id>")
export interface PlayedChart extends Played {
  song: string;
  level: string;
  fan?: FanChart;
}

export interface Page<T> {
  items: T[];
  more: boolean;
}

export interface Activity {
  song: string;
  level: string;
  score: number;
  rank: number;
  date: number;
  fan?: FanChart;
}

export interface First {
  player: PlayerName;
  song: string;
  level: string;
  score: number;
  date: number;
  replay: string | null;
}

export interface Firsts {
  firsts: First[];
  rooms: number;
}

// a list shows this many first, then this many more each time
export const LIST_FIRST = 12;
export const LIST_MORE = 30;

export interface PlayerProfile {
  player: PlayerName;
  roles: Role[];
  intro: string;
  // a song id, "Introduction" by default and empty when not shared
  background: string;
  rks: number;
  rank: number | null;
  points: number;
  pointsRank: number | null;
  unlisted: boolean;
  joined: number;
  seen: number;
  stats: {
    plays: number;
    // perfects, goods and bads
    notes: number;
    accuracy: number | null;
    maxcombo: number;
    cleared: number;
    fc: number;
    phi: number;
  };
  // from their uploaded save, `challenge` as saves keep it (see challengeRank)
  progress: { challenge: number; levels: { cleared: number; fc: number; phi: number }[] } | null;
  // `counted`: among the best 27, then the 3 best Phi, that make their RKS
  top: (PlayedChart & { status: PlayStatus; rks: number; counted: boolean })[];
  // what pays them points, the best first: on each chart their best value, with modifiers or without
  paid: PlayerProfile["top"];
  recent: Page<PlayedChart>;
  activity: Page<Activity>;
  history: { day: string; rks: number; rank: number }[];
  // the starred songs the site knows, the last starred first. null when the player hides them
  favourites: string[] | null;
}

export const PLAYS_PAGE = 50;

// link preview sizes (server/cards/), a chart ranking's is like a replay's
export const CARDS = { player: { width: 1600, height: 900 }, replay: { width: 1200, height: 630 } };
export const CARD_PLACES = 8; // the places a chart ranking's card shows, its podium and the rows under it

// the API read inside the server, during the server render too, so link previews show what the page does
export async function api<T>(path: string, init?: RequestInit): Promise<T | null> {
  const response = await serverFetch(path, init);
  return response.ok ? response.json() : null;
}

// a song's cover colour (scripts/build-accents.ts), the stripe of its link previews like on the chart pages
const accentOf = (song: string | undefined): string | undefined => song && game().accents![song];

export const profilePath = (id: string) => `/api/players/${encodeURIComponent(id)}`;

// coloured by their illustration, else by their top chart
export const getProfile = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const profile = await api<PlayerProfile>(profilePath(id));
    return (
      profile && {
        ...profile,
        themeColor: accentOf(profile.background) ?? accentOf(profile.top[0]?.song),
      }
    );
  });

export const replayInfoPath = (id: string) => `/api/replays/${encodeURIComponent(id)}/info`;

export const getReplayInfo = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const info = await api<ReplayInfo>(replayInfoPath(id));
    return info && { ...info, themeColor: accentOf(info.song) };
  });

export const boardOf = (search: { verified?: boolean; mods?: boolean }): Board =>
  search.mods ? 2 : search.verified ? 1 : 0;

// q searches the players
export function rankingPath(path: string, page: number, board: Board, q = "") {
  const query = new URLSearchParams({ page: String(page), q });
  if (board) query.set(board === 2 ? "mods" : "verified", "1");
  return `${path}?${query}`;
}

// a ranking always answers, nothing back is the server failing
export async function ranking<T>(path: string, init?: RequestInit): Promise<T> {
  const data = await api<T>(path, init);
  if (!data) throw new Error(`${path} failed`);
  return data;
}

export const chartCountsPath = (verified: boolean) =>
  rankingPath("/api/charts", 1, verified ? 1 : 0);

export const getChartCounts = createServerFn({ method: "GET" })
  .validator((verified: boolean) => verified)
  .handler(({ data }) => ranking<ChartCount[]>(chartCountsPath(data)));

export const chartPlaysPath = (song: string, level: string, page: number, board: Board) =>
  rankingPath(`/api/charts/${encodeURIComponent(song)}/${encodeURIComponent(level)}`, page, board);

export const getChartPlays = createServerFn({ method: "GET" })
  .validator((search: { song: string; level: string; page: number; board: Board }) => search)
  .handler(({ data }) =>
    ranking<ChartPlays>(chartPlaysPath(data.song, data.level, data.page, data.board)),
  );

export const FIRSTS_PATH = "/api/firsts";

export const getFirsts = createServerFn({ method: "GET" }).handler(
  async () => (await api<Firsts>(FIRSTS_PATH)) ?? { firsts: [], rooms: 0 },
);
