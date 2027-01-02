import { createServerFn } from "@tanstack/react-start";
import type { Messages } from "./i18n/messages";
import { api, type PlayerName } from "./plays";
import type { DuelPhase, DuelPlay, DuelSettings, DuelWhy } from "./rooms";

export type TournamentState = "open" | "seeded" | "running" | "done" | "cancelled";
// live: its songs were drawn
export type MatchState = "pending" | "open" | "live" | "done";
export type MatchWhy = DuelWhy | "absent" | "bye";
export type Seeding = "rks" | "random";

export interface RoundSettings extends DuelSettings {
  // when its matches open, as soon as their players are known without it
  at?: number;
}

// `plays` and `totals` are by player id
export interface MatchResult {
  totals: Record<string, number>;
  rounds: { song: string; level: string; tiebreak?: true; plays: Record<string, DuelPlay> }[];
}

// round 1 is the first, the match for the third place is slot 1 of the final's
export interface TournamentMatch {
  round: number;
  slot: number;
  third?: true;
  // player ids
  a: string | null;
  b: string | null;
  state: MatchState;
  // when it opens instead of at its round's time, 0 for right away
  at: number | null;
  winner: string | null;
  why: MatchWhy | null;
  room: string | null;
  opened: number | null;
  ended: number | null;
  result: MatchResult | null;
  // of an open or live match, as its room is. `here` is who is in it, `stuck` when they share too few songs to start
  live?: { phase: DuelPhase; here: string[]; left?: number; stuck?: true };
}

export interface Entrant {
  player: PlayerName;
  seed: number | null;
  rks: number;
  // by how many players a round has, how many songs of its range they have unlocked
  charts: Record<string, number>;
}

// "time" moves a match and "round" a whole round, what isn't about either has round 0
export interface Decision {
  round: number;
  slot: number;
  by: PlayerName;
  at: number;
  what: "lose" | "song" | "match" | "remove" | "time" | "round" | "pause" | "resume";
  player?: PlayerName;
}

export interface TournamentView {
  id: string;
  name: string;
  host: PlayerName;
  staff: PlayerName[];
  state: TournamentState;
  // opens no match until it's resumed
  paused: boolean;
  cap: number;
  seeding: Seeding;
  // minutes for a missing player
  wait: number;
  third: boolean;
  // by how many players a round has: "2" is the final
  rounds: Record<string, RoundSettings>;
  // the bracket's, 0 until it's drawn
  size: number;
  players: Entrant[];
  matches: TournamentMatch[];
  decisions: Decision[];
  created: number;
  started: number | null;
  ended: number | null;
}

export interface TournamentSummary {
  id: string;
  name: string;
  state: TournamentState;
  players: number;
  cap: number;
  role: "host" | "staff" | "player";
  // for its host and staff
  code?: string;
  paused?: true;
  // the match waiting for the player, without a room until it opens, `at` a time or once the tournament goes on
  next?: { room?: string; at?: number; against: PlayerName; size: number; third?: true };
  winner?: PlayerName;
}

// one anyone finds on the site. `size` is how many players the round being played has
export interface StartedTournament {
  id: string;
  name: string;
  host: PlayerName;
  state: TournamentState;
  paused: boolean;
  players: number;
  size: number;
  winner?: PlayerName;
}

export const CAP = [4, 128] as const;
export const WAIT = [5, 30] as const;

/** how many players each round has, the final first */
export function roundSizes(players: number) {
  const sizes = [2];
  while (sizes.at(-1)! < players) sizes.push(sizes.at(-1)! * 2);
  return sizes;
}

type Timed = { size: number; rounds: Record<string, RoundSettings> };

export const sizeOf = (
  { size }: Pick<Timed, "size">,
  { round, third }: Pick<TournamentMatch, "round" | "third">,
) => (third ? 2 : size / 2 ** (round - 1));

/** when a match opens, 0 for right away */
export const timeOf = (row: Timed, match: Pick<TournamentMatch, "round" | "third" | "at">) =>
  match.at ?? row.rounds[sizeOf(row, match)]?.at ?? 0;

/** a round's name, by how many players it has */
export function roundOf(
  { tournaments: t }: Messages,
  { size, third }: { size: number; third?: true },
) {
  if (third) return t.third;
  const names: Record<number, string> = { 2: t.final, 4: t.semifinals, 8: t.quarterfinals };
  return names[size] ?? t.round(size);
}

/** who won the final */
export const championOf = ({ size, players, matches }: TournamentView) => {
  const final = matches.find((match) => match.round === Math.log2(size) && !match.third);
  return players.find(({ player }) => player.id === final?.winner)?.player;
};

export const TOURNAMENTS_PATH = "/api/tournaments";
export const tournamentPath = (id: string) => `${TOURNAMENTS_PATH}/${encodeURIComponent(id)}`;
export const tournamentLink = (id: string, code?: string) =>
  `phigrospp://tournament/${id}${code ? `/${code}` : ""}`;

export const getTournament = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(({ data: id }) => api<TournamentView>(tournamentPath(id)));
