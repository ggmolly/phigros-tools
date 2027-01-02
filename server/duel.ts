import { randomInt } from "node:crypto";
import { catalogSong, constantOf, gameSongId } from "../src/catalog";
import type { PlayerName } from "../src/plays";
import type {
  DuelCard,
  DuelPhase,
  DuelRange,
  DuelRound,
  DuelSettings,
  DuelSongs,
  DuelView,
  DuelWhy,
} from "../src/rooms";

// the rules of a 1v1: picks and bans of charts drawn at random, or all of them played as drawn, then the highest total
// accuracy wins. ported from srxomoiden's phigros-tournament-mod (github.com/srxomoiden/phigros-tournament-mod,
// server/src/rules.ts)

/** in ms: to see who won the coin flip, to pick or ban, before a song starts by itself, to say what a song the other left
 * counts for, to come back */
export const LIMITS = {
  flip: 5000,
  turn: 30_000,
  autostart: 60_000,
  ask: 30_000,
  away: 120_000,
};

export type Side = 0 | 1;
type Chart = Pick<DuelCard, "song" | "id" | "level" | "constant">;
// `zero`: given up, scored as 0%
export interface Play {
  perfect: number;
  good: number;
  bad: number;
  miss: number;
  score: number;
  zero?: true;
}
type Plays = [Play | null, Play | null];

export interface Duel extends DuelSettings {
  phase: DuelPhase;
  deadline: number | null;
  // who won the flip comes first
  players: [PlayerName, PlayerName] | null;
  cards: DuelCard[];
  turn: number;
  rounds: { entry: number; tiebreak?: true; plays: Plays }[];
  round: number;
  asked: Side | null;
  winner: Side | "draw" | null;
  why: DuelWhy | null;
  // the settings the songs were drawn with, which the host may have changed since
  drawn?: Pick<DuelSettings, "songs" | "random">;
}

type Step = { by: Side; kind: "pick" | "ban" };
const pick = (by: Side): Step => ({ by, kind: "pick" });
const ban = (by: Side): Step => ({ by, kind: "ban" });
const STEPS: Record<DuelSongs, Step[]> = {
  3: [pick(0), pick(1), ban(1), ban(0)],
  5: [pick(0), pick(1), pick(1), pick(0), ban(1), ban(0)],
};

/** the songs drawn for a match: one stays once all steps are done, and at random two are kept for a tiebreak */
export const needs = (songs: DuelSongs) => STEPS[songs].length + 1;
const other = (side: Side): Side => (side === 0 ? 1 : 0);
const notes = (p: Play) => p.perfect + p.good + p.bad + p.miss;
const accuracy = (p: Play) => (100 * p.perfect + 65 * p.good) / notes(p);

export const newDuel = ({ range, songs, random }: DuelSettings): Duel => ({
  range,
  songs,
  random,
  phase: "waiting",
  deadline: null,
  players: null,
  cards: [],
  turn: 0,
  rounds: [],
  round: 0,
  asked: null,
  winner: null,
  why: null,
});

// a pool is a list of `<level> <the game's song id>`
function chartOf(entry: string): Chart | undefined {
  const level = entry.slice(0, 2) as Chart["level"];
  const id = entry.slice(3);
  const song = gameSongId(id);
  const known = catalogSong(song);
  // the game has a constant of 0 where a song has no such level
  const constant = Math.round(((known && constantOf(known, level)) || 0) * 10);
  return constant ? { song, id, level, constant } : undefined;
}

/** the charts a game tells it has unlocked, without those the site doesn't know */
export const pooled = (IN: string[], AT: string[]) =>
  [...new Set([...IN.map((id) => `IN ${id}`), ...AT.map((id) => `AT ${id}`)])].filter(chartOf);

/** the charts of the range both have */
export function shared(a: string[], b: string[], [low, high]: DuelRange): Chart[] {
  const charts = (pool: string[]) =>
    new Map(pool.map((entry) => chartOf(entry)!).map((c) => [`${c.level} ${c.song}`, c]));
  const theirs = charts(b);
  return [...charts(a)].flatMap(([key, chart]) =>
    theirs.has(key) && low <= chart.constant && chart.constant <= high ? [chart] : [],
  );
}

export const titles = (charts: Chart[]) => new Set(charts.map((chart) => chart.song)).size;

/** the songs of a pool in each range */
export function countsIn(pool: string[], ranges: [string, DuelRange][]) {
  const charts = pool.map((entry) => chartOf(entry)!);
  const within = ([low, high]: DuelRange) =>
    charts.filter(({ constant }) => low <= constant && constant <= high);
  return Object.fromEntries(ranges.map(([name, range]) => [name, titles(within(range))]));
}

export function shuffled<T>(list: T[]): T[] {
  const mixed = [...list];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [mixed[i], mixed[j]] = [mixed[j]!, mixed[i]!];
  }
  return mixed;
}

/** draws the songs, then flips the coin or has them played as drawn */
export function draw(
  duel: Duel,
  [a, b]: [PlayerName, PlayerName],
  charts: Chart[],
  entry: () => number,
  now: number,
) {
  const drawn = new Map<string, Chart>();
  for (const chart of shuffled(charts))
    if (drawn.size < needs(duel.songs) && !drawn.has(chart.song)) drawn.set(chart.song, chart);
  Object.assign(duel, {
    ...newDuel(duel),
    drawn: { songs: duel.songs, random: duel.random },
    players: randomInt(2) ? [b, a] : [a, b],
    cards: [...drawn.values()].map((chart) => ({ ...chart, entry: entry(), state: "open" })),
  });
  if (!duel.random) return enter(duel, "choosing", now + LIMITS.flip + LIMITS.turn);
  for (const card of duel.cards.slice(0, duel.songs)) decide(duel, card);
  prepare(duel, now);
}

/** has a card nobody picked played, a banned one stays shown as such */
function decide(duel: Duel, card: DuelCard, tiebreak?: true) {
  if (card.state === "open") card.state = "decider";
  duel.rounds.push({ entry: card.entry, tiebreak, plays: [null, null] });
}

const turnOf = (duel: Duel) => STEPS[duel.songs][duel.turn]!.by;

function enter(duel: Duel, phase: DuelPhase, deadline: number | null) {
  duel.phase = phase;
  duel.deadline = deadline;
}

/** before a song, which starts once both are ready or by itself */
function prepare(duel: Duel, now: number) {
  duel.rounds[duel.round]!.plays = [null, null];
  duel.asked = null;
  enter(duel, "ready", now + LIMITS.autostart);
}

function finish(duel: Duel, winner: Side | "draw", why: DuelWhy | null) {
  Object.assign(duel, { winner, why, asked: null });
  enter(duel, "waiting", null);
}

function take(duel: Duel, card: DuelCard, now: number, random?: true) {
  const { by, kind } = STEPS[duel.songs][duel.turn]!;
  Object.assign(card, { state: kind, by: duel.players![by].id, random });
  if (kind === "pick") duel.rounds.push({ entry: card.entry, plays: [null, null] });
  duel.turn++;
  if (duel.turn < STEPS[duel.songs].length) {
    duel.deadline = now + LIMITS.turn;
    return;
  }
  decide(duel, duel.cards.find((each) => each.state === "open")!);
  prepare(duel, now);
}

export function choose(duel: Duel, side: Side, entry: number, now: number) {
  const card = duel.cards.find((each) => each.entry === entry);
  if (duel.phase !== "choosing" || turnOf(duel) !== side || card?.state !== "open") return;
  take(duel, card, now);
}

const anyOf = <T>(list: T[]) => list[randomInt(list.length)]!;

/** the time to choose or to settle is up */
export function expire(duel: Duel, now: number) {
  if (duel.phase === "settling") prepare(duel, now);
  if (duel.phase === "choosing")
    take(duel, anyOf(duel.cards.filter((card) => card.state === "open")), now, true);
}

/** the plays' accuracies added up in whole numbers: { of, in } is of / in percents */
const sum = (plays: Play[]) =>
  plays.reduce(
    (a, p) => {
      const n = BigInt(notes(p));
      return { of: a.of * n + BigInt(100 * p.perfect + 65 * p.good) * a.in, in: a.in * n };
    },
    { of: 0n, in: 1n },
  );

/** above 0 when `a` is better: by the accuracies, never rounded, and by the game's score */
function compare(a: Play[], b: Play[]) {
  const [x, y] = [sum(a), sum(b)];
  const [left, right] = [x.of * y.in, y.of * x.in];
  const points = (plays: Play[]) => plays.reduce((total, p) => total + p.score, 0);
  return { acc: left > right ? 1 : left < right ? -1 : 0, score: points(a) - points(b) };
}

const DIGITS = 10_000_000_000n;

/** the accuracies added up, to show. a tiebreak isn't part of it, equal ones are the very same number */
function total(duel: Duel, side: Side) {
  const plays = duel.rounds.flatMap(({ tiebreak, plays }) => (tiebreak ? [] : (plays[side] ?? [])));
  const { of, in: over } = sum(plays);
  return Number((of * DIGITS) / over) / Number(DIGITS);
}

/** a song has both plays: the next one, a tiebreak or the end */
function advance(duel: Duel, now: number) {
  if (duel.round + 1 < duel.songs) {
    duel.round++;
    return prepare(duel, now);
  }
  const last = duel.rounds[duel.round]!;
  const counted = last.tiebreak ? [last] : duel.rounds;
  const of = (side: Side) => counted.map(({ plays }) => plays[side]!);
  const { acc, score } = compare(of(0), of(1));
  if (acc || score)
    return finish(
      duel,
      (acc || score) > 0 ? 0 : 1,
      last.tiebreak ? "tiebreak" : acc ? "acc" : "score",
    );
  const unplayed = duel.cards.filter(
    ({ entry }) => !duel.rounds.some((round) => round.entry === entry),
  );
  if (!unplayed.length) return finish(duel, "draw", null);
  decide(duel, anyOf(unplayed), true);
  duel.round++;
  prepare(duel, now);
}

/** a song ended for both, null for who left it: the other says what becomes of it, both out play it again */
export function played(duel: Duel, plays: Plays, now: number) {
  if (duel.phase !== "playing") return;
  const [a, b] = plays;
  if (!a && !b) return prepare(duel, now);
  duel.rounds[duel.round]!.plays = plays;
  if (a && b) return advance(duel, now);
  duel.asked = a ? 0 : 1;
  enter(duel, "settling", now + LIMITS.ask);
}

export function settle(duel: Duel, side: Side, again: boolean, now: number) {
  if (duel.phase !== "settling" || side !== duel.asked) return;
  if (again) return prepare(duel, now);
  const { plays } = duel.rounds[duel.round]!;
  const miss = notes(plays[side]!);
  plays[other(side)] = { perfect: 0, good: 0, bad: 0, miss, score: 0, zero: true };
  duel.asked = null;
  advance(duel, now);
}

/** the song before the one to come is played again, or the one being settled. false when there's none */
export function replay(duel: Duel, now: number) {
  const { phase, round, rounds } = duel;
  if (phase !== "settling" && (phase !== "ready" || round === 0)) return false;
  if (phase === "ready") {
    if (rounds[round]!.tiebreak) rounds.pop();
    duel.round--;
  }
  prepare(duel, now);
  return true;
}

export function forfeit(duel: Duel, side: Side, why: "left" | "staff") {
  if (duel.phase !== "waiting") finish(duel, other(side), why);
}

export function view(
  duel: Duel,
  now: number,
): Omit<DuelView, "told" | "common" | "needs" | "bracket" | "staff"> {
  const { range, songs, random, phase, deadline, players, turn, round, asked, winner, why } = duel;
  const drawn = duel.drawn ?? duel;
  const dealt = new Set(duel.rounds.map(({ entry }) => entry));
  const byId = <T>(of: (side: Side) => T | null) =>
    Object.fromEntries(
      (players ?? []).flatMap(({ id }, side) => {
        const value = of(side as Side);
        return value === null ? [] : [[id, value]];
      }),
    );
  const left = deadline === null ? undefined : Math.max(0, deadline - now);
  const flip = phase === "choosing" && turn === 0 ? left! - LIMITS.turn : 0;
  return {
    range,
    songs,
    random,
    phase,
    left,
    flip: flip > 0 ? flip : undefined,
    players: players ?? undefined,
    steps:
      players && !drawn.random
        ? STEPS[drawn.songs].map(({ by, kind }) => ({ by: players[by].id, kind }))
        : [],
    turn,
    // the songs kept for a tiebreak stay unknown until they're played
    cards: drawn.random ? duel.cards.filter(({ entry }) => dealt.has(entry)) : duel.cards,
    rounds: duel.rounds.map(
      ({ entry, tiebreak, plays }): DuelRound => ({
        entry,
        tiebreak,
        plays: byId((side) => {
          const p = plays[side];
          return p && { accuracy: accuracy(p), score: p.score, zero: p.zero };
        }),
      }),
    ),
    round,
    totals: byId((side) => total(duel, side)),
    asked: asked === null ? undefined : players![asked].id,
    winner: winner === null ? undefined : winner === "draw" ? winner : players![winner].id,
    why: why ?? undefined,
  };
}
