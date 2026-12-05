import { createServerFn } from "@tanstack/react-start";
import { serverFetch } from "nitro/app";
import { game } from "./game";
import type { Tally } from "./pigeon";
import type { Role } from "./roles";
/** The leaderboard, from players' uploaded bests: `GET /api/players`, `GET /api/charts` and `GET /api/charts/<id>/<level>`. */

/** A player as the site shows them: their avatar and name#number, and the id their page is at. */
export interface PlayerName {
  id: string;
  name: string;
  number: number;
  /** The game's avatar key, "" for its default. */
  avatar: string;
}

/** A player's number on 4 digits, as their tag shows it. */
export const tagNumber = (number: number) => String(number).padStart(4, "0");

/** A player as name#number. */
export const tagOf = ({ name, number }: PlayerName) => `${name}#${tagNumber(number)}`;

/**
 * What counts on the leaderboard: a verified replay, or a record the player's game sent, with no replay. A declared
 * record was typed by the player on the site: only their own page lists it, and it counts for nothing.
 */
export type PlayStatus = "verified" | "imported" | "declared";

/**
 * What a chart's leaderboard counts: 0 for verified replays and imported records, 1 for verified replays only, 2 for
 * the plays with modifiers: each player's best verified replay with each set of them, ranked by total.
 */
export type Board = 0 | 1 | 2;

/** A score played with modifiers (src/modifiers.ts): their bits, 0 for none, and the total they give the score. */
export interface Modded {
  score: number;
  mods: number;
  total: number;
}

/** A player's best on a chart: an uploaded replay, or an imported record. */
export interface Play extends Modded {
  id: string;
  rank: number;
  player: PlayerName;
  accuracy: number;
  /** The timing accuracy of its replay (`timingAccuracy` in src/judge.ts), null without one. */
  timing: number | null;
  fc: boolean;
  status: PlayStatus;
  /** When it was played, in ms, null for an imported record. */
  date: number | null;
  /** The replay to watch, null for an imported record. */
  replay: string | null;
}

/** Who played a replay and what they got, from `GET /api/replays/<id>/info`. */
export interface ReplayInfo
  extends Modded,
    Pick<Tally, "maxcombo" | "perfect" | "good" | "bad" | "miss"> {
  player: PlayerName;
  song: string;
  level: string;
  /** The chart it was played on, its file in chart-data (`chartOf` in server/game.ts): mostly its level. */
  chart: string;
  status: "pending" | "verified" | "unverified";
  /** When it was played, in ms. */
  date: number;
  accuracy: number;
  /** Its timing accuracy (`timingAccuracy` in src/judge.ts), null until the worker judged it. */
  timing: number | null;
  fc: boolean;
  /** The Phigros++ version it was played with. */
  phigrospp: string;
}

/** How many players a chart has and the best ones. */
export interface ChartPlays {
  count: number;
  plays: Play[];
}

/** A player's place by RKS. */
export interface PlayerRank {
  rank: number;
  player: PlayerName;
  rks: number;
  /** Set for admins only, who see the players hidden from the leaderboards. */
  unlisted?: true;
}

export interface PlayerRanking {
  count: number;
  players: PlayerRank[];
}

/** A chart with uploaded plays, by the catalog's song id. */
export interface ChartCount {
  song: string;
  level: string;
  count: number;
}

/** A chart a player played, as their page lists it. */
export interface PlayedChart extends Modded {
  song: string;
  level: string;
  accuracy: number;
  /** The timing accuracy of its replay (`timingAccuracy` in src/judge.ts), null without one. */
  timing: number | null;
  fc: boolean;
  /** When it was played, in ms, null for an imported record. */
  date: number | null;
  /** The verified replay to watch, if there's one. */
  replay: string | null;
}

/** Some of a list, and whether more follow. */
export interface Page<T> {
  items: T[];
  more: boolean;
}

/** The rank a player's new best took on a chart. */
export interface Activity {
  song: string;
  level: string;
  score: number;
  rank: number;
  date: number;
}

/** A verified replay that took rank 1 on its chart, as the signed-out home page lists them. */
export interface First {
  player: PlayerName;
  song: string;
  level: string;
  score: number;
  date: number;
  replay: string | null;
}

/** The latest ranks 1 and how many rooms are open, from `GET /api/firsts`. */
export interface Firsts {
  firsts: First[];
  rooms: number;
}

/** A profile's lists show this many first, then this many more each time. */
export const LIST_FIRST = 12;
export const LIST_MORE = 30;

/** A player's page, from `GET /api/players/<id>`: their profile, stats and plays, like an osu! profile. */
export interface PlayerProfile {
  player: PlayerName;
  /** Each shows as a tag on their card, "admin" opens /admin too. */
  roles: Role[];
  intro: string;
  /** The illustration they show in Phigros, a song id ("Introduction" by default, empty when not shared). */
  background: string;
  rks: number;
  /** Among listed players by RKS, null while unlisted or without RKS. */
  rank: number | null;
  unlisted: boolean;
  /** When they joined and were last seen, in ms. */
  joined: number;
  seen: number;
  stats: {
    plays: number;
    /** Perfects, goods and bads. */
    notes: number;
    /** The average accuracy of their plays, null before any. */
    accuracy: number | null;
    maxcombo: number;
    cleared: number;
    fc: number;
    phi: number;
  };
  /** From their uploaded save: the Challenge Mode rank as saves keep it (see challengeRank), and the charts cleared,
   * full combo and Phi of each difficulty. Null without a save. */
  progress: { challenge: number; levels: { cleared: number; fc: number; phi: number }[] } | null;
  /** Every best and declared record by its chart RKS, saying which count towards their RKS (best 27, then the 3 best
   * Phi). */
  top: (PlayedChart & { status: PlayStatus; rks: number; counted: boolean })[];
  recent: Page<PlayedChart>;
  activity: Page<Activity>;
  /** Their RKS and rank once a day, oldest first. */
  history: { day: string; rks: number; rank: number }[];
}

export const PLAYS_PAGE = 50;

/** The sizes of the link preview images of players and replays (server/card.tsx), a chart ranking's is like a replay's. */
export const CARDS = { player: { width: 1600, height: 900 }, replay: { width: 1200, height: 630 } };

// the API read inside the server, during the server render too, so link previews show what the page does
export async function api<T>(path: string, init?: RequestInit): Promise<T | null> {
  const response = await serverFetch(path, init);
  return response.ok ? response.json() : null;
}

// a song's cover colour (scripts/build-accents.ts), the stripe of its link previews like on the chart pages
const accentOf = (song: string | undefined): string | undefined => song && game().accents![song];

/** A player's page with the colour of their illustration, else of their top chart, null for an unknown id. */
export const getProfile = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const profile = await api<PlayerProfile>(`/api/players/${encodeURIComponent(id)}`);
    return (
      profile && {
        ...profile,
        themeColor: accentOf(profile.background) ?? accentOf(profile.top[0]?.song),
      }
    );
  });

/** Who played a replay with the colour of its song, null for an unknown one. */
export const getReplayInfo = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const info = await api<ReplayInfo>(`/api/replays/${encodeURIComponent(id)}/info`);
    return info && { ...info, themeColor: accentOf(info.song) };
  });

/** The board a ranking's search asks for. */
export const boardOf = (search: { verified?: boolean; mods?: boolean }): Board =>
  search.mods ? 2 : search.verified ? 1 : 0;

// a ranking always answers, nothing back is the server failing. q searches the players
export async function ranking<T>(
  path: string,
  page: number,
  board: Board,
  q = "",
  init?: RequestInit,
): Promise<T> {
  const query = new URLSearchParams({ page: String(page), q });
  if (board) query.set(board === 2 ? "mods" : "verified", "1");
  const data = await api<T>(`${path}?${query}`, init);
  if (!data) throw new Error(`${path} failed`);
  return data;
}

/** Every chart with plays, most players first. */
export const getChartCounts = createServerFn({ method: "GET" })
  .validator((verified: boolean) => verified)
  .handler(({ data }) => ranking<ChartCount[]>("/api/charts", 1, data ? 1 : 0));

/** One page of a chart's players. */
export const getChartPlays = createServerFn({ method: "GET" })
  .validator((search: { song: string; level: string; page: number; board: Board }) => search)
  .handler(({ data }) =>
    ranking<ChartPlays>(
      `/api/charts/${encodeURIComponent(data.song)}/${encodeURIComponent(data.level)}`,
      data.page,
      data.board,
    ),
  );

export const getFirsts = createServerFn({ method: "GET" }).handler(
  async () => (await api<Firsts>("/api/firsts")) ?? { firsts: [], rooms: 0 },
);
