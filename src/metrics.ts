import {
  type CatalogSong,
  canonicalSongId,
  catalogSong,
  catalogSongs,
  compareText,
} from "./catalog";
import { LEVELS, type SongRecord, type Summary } from "./modules";

type Ruleset = "legacy-b19" | "b30";
const SLOTS: Record<Ruleset, { best: number; phi: number }> = {
  b30: { best: 27, phi: 3 },
  "legacy-b19": { best: 19, phi: 1 },
};

export interface ChartMetric {
  key: string;
  songId: string;
  title: string;
  artist: string;
  level: (typeof LEVELS)[number];
  levelIndex: number;
  constant: number;
  score: number;
  accuracy: number;
  fc: boolean;
  phi: boolean;
  rks: number;
}

export interface RankingResult {
  ruleset: Ruleset;
  rankingScore: number;
  best: ChartMetric[];
  phi: ChartMetric[];
  cutoff: number;
  divisor: number;
  charts: ChartMetric[];
}

// records below 70% give zero
export function chartRks(accuracy: number, constant: number): number {
  if (accuracy < 70) return 0;
  if (accuracy >= 100) return constant;
  return constant * ((accuracy - 55) / 45) ** 2;
}

// the best 100 values count, from the best down, each worth 0.95 of the one before
export const POINTED = 100;
export const pointsAt = (value: number, place: number) =>
  place < POINTED ? 100 * value * 0.95 ** place : 0;
export const pointsOf = (values: number[]) =>
  values.sort((a, b) => b - a).reduce((sum, value, place) => sum + pointsAt(value, place), 0);

function accuracyForRks(rks: number, constant: number): number | undefined {
  if (constant <= 0 || rks < 0 || rks > constant) return undefined;
  if (rks === 0) return 70;
  const accuracy = 55 + 45 * Math.sqrt(rks / constant);
  return accuracy <= 100 ? Math.max(70, accuracy) : undefined;
}

function rulesetForGameVersion(gameVersion?: number): Ruleset {
  // Phigros 3.11.0 is save gameVersion 122 and introduced 3 Phi + B27
  return gameVersion !== undefined && gameVersion < 122 ? "legacy-b19" : "b30";
}

function order(a: ChartMetric, b: ChartMetric) {
  return b.rks - a.rks || compareText(a.songId, b.songId) || a.levelIndex - b.levelIndex;
}

function chartMetrics(document: {
  songs: readonly Pick<SongRecord, "songId" | "fc" | "levels">[];
}): ChartMetric[] {
  const charts: ChartMetric[] = [];
  for (const song of document.songs) {
    const metadata = catalogSong(song.songId);
    if (!metadata || metadata.unranked) continue;
    song.levels.forEach((record, levelIndex) => {
      const constant = metadata.constants[levelIndex];
      if (!record || constant === null || constant === undefined) return;
      charts.push({
        ...blankChart(metadata, levelIndex, constant),
        key: `${song.songId}:${LEVELS[levelIndex]}`,
        songId: song.songId,
        score: record.score,
        accuracy: record.accuracy,
        fc: Boolean((song.fc >> levelIndex) & 1),
        phi: record.accuracy >= 100,
        rks: chartRks(record.accuracy, constant),
      });
    });
  }
  return charts.sort(order);
}

export function blankChart(song: CatalogSong, levelIndex: number, constant: number): ChartMetric {
  return {
    key: `${song.id}:${LEVELS[levelIndex]}`,
    songId: song.id,
    title: song.title,
    artist: song.artist,
    level: LEVELS[levelIndex]!,
    levelIndex,
    constant,
    score: 0,
    accuracy: 0,
    fc: false,
    phi: false,
    rks: 0,
  };
}

function rankCharts(charts: ChartMetric[], ruleset: Ruleset): RankingResult {
  charts.sort(order);
  const slots = SLOTS[ruleset];
  const divisor = slots.best + slots.phi;
  const best = charts.slice(0, slots.best);
  const phi = charts.filter((chart) => chart.phi).slice(0, slots.phi);
  const rankingScore = [...best, ...phi].reduce((sum, chart) => sum + chart.rks, 0) / divisor;
  return { ruleset, rankingScore, best, phi, cutoff: best.at(-1)?.rks ?? 0, divisor, charts };
}

export function calculateRanking(
  document: { songs: readonly Pick<SongRecord, "songId" | "fc" | "levels">[]; summary?: Summary },
  ruleset = rulesetForGameVersion(document.summary?.gameVersion),
): RankingResult {
  return rankCharts(chartMetrics(document), ruleset);
}

// a player's bests, one per chart, as the songs of a save
export function songsOf(
  bests: { song: string; level: string; score: number; accuracy: number; fc: boolean }[],
) {
  const songs = new Map<string, Pick<SongRecord, "songId" | "fc" | "levels">>();
  for (const best of bests) {
    const song = songs.get(best.song) ?? {
      songId: best.song,
      fc: 0,
      levels: [null, null, null, null],
    };
    const index = LEVELS.indexOf(best.level as (typeof LEVELS)[number]);
    song.levels[index] = best;
    if (best.fc) song.fc |= 1 << index;
    songs.set(best.song, song);
  }
  return [...songs.values()];
}

export function projectAccuracy(
  result: RankingResult,
  key: string,
  accuracy: number,
): RankingResult {
  if (accuracy < 0 || accuracy > 100) throw new Error("Target accuracy must be between 0 and 100");
  return rankCharts(
    result.charts.map((chart) =>
      chart.key === key
        ? {
            ...chart,
            accuracy,
            phi: accuracy >= 100,
            rks: chartRks(accuracy, chart.constant),
          }
        : { ...chart },
    ),
    result.ruleset,
  );
}

export interface GoalCandidate extends ChartMetric {
  targetAccuracy: number;
  targetChartRks: number;
}

// the smallest RKS that reads 0.01 higher at two decimals
export const nextGoal = (rks: number) => (Math.floor(rks * 100 + 0.5) + 0.5) / 100;

export function goalCandidates(result: RankingResult, targetRanking: number): GoalCandidate[] {
  const gap = (targetRanking - result.rankingScore) * result.divisor;
  if (gap <= 0) return [];
  const slots = SLOTS[result.ruleset];
  const inBest = new Set(result.best.map((chart) => chart.key));
  const phiMin = result.phi.length >= slots.phi ? result.phi.at(-1)!.rks : 0;
  const displaced = inBest.size >= slots.best ? result.cutoff : 0;
  const played = new Set(
    result.charts.map((chart) => `${canonicalSongId(chart.songId)}:${chart.levelIndex}`),
  );
  const pool = result.charts.concat(
    catalogSongs.flatMap((song) =>
      song.constants.flatMap((constant, levelIndex) =>
        constant === null || song.unranked || played.has(`${song.id}:${levelIndex}`)
          ? []
          : [blankChart(song, levelIndex, constant)],
      ),
    ),
  );
  return pool
    .flatMap((chart) => {
      if (chart.phi) return []; // already AP'd at its constant: nothing left to gain
      // cheapest path: enter the best list or rise within it
      const base = inBest.has(chart.key) ? chart.rks : displaced;
      const needed = base + gap;
      const accuracy = accuracyForRks(needed, chart.constant);
      if (accuracy !== undefined && accuracy < 100 && accuracy > chart.accuracy) {
        return [{ ...chart, targetAccuracy: accuracy, targetChartRks: needed }];
      }
      // AP gives the constant and, past the weakest Phi chart, a Phi slot too
      const apDelta = Math.max(0, chart.constant - base) + Math.max(0, chart.constant - phiMin);
      return result.rankingScore + apDelta / result.divisor >= targetRanking
        ? [{ ...chart, targetAccuracy: 100, targetChartRks: chart.constant }]
        : [];
    })
    .sort(
      (a, b) =>
        Number(b.accuracy > 0) - Number(a.accuracy > 0) ||
        a.targetAccuracy - b.targetAccuracy ||
        order(a, b),
    );
}

// accuracy % lost per constant level above the hardest chart played
const DROP_PER_LEVEL = 4;

// a Gaussian weighted average of the player's records near that constant, falling steeply past their hardest chart
// since nothing is known above it. undefined with too few records
export function constantModel(
  charts: readonly ChartMetric[],
): (constant: number) => number | undefined {
  const points = charts.filter((chart) => chart.accuracy > 0);
  if (points.length < 5) return () => undefined;
  const constants = points.map((point) => point.constant);
  const hardest = Math.max(...constants);
  const easiest = Math.min(...constants);
  const nearby = (constant: number) => {
    let weights = 0,
      sum = 0;
    for (const point of points) {
      const weight = Math.exp(-(((point.constant - constant) / 0.9) ** 2));
      weights += weight;
      sum += weight * point.accuracy;
    }
    return sum / weights;
  };
  return (constant) => {
    if (constant > hardest)
      return Math.max(0, nearby(hardest) - DROP_PER_LEVEL * (constant - hardest));
    if (constant < easiest) return Math.min(100, nearby(easiest) + (easiest - constant));
    return nearby(constant);
  };
}

export type ListKind = "b30" | "fc30" | "x30" | "ct30";

// b30: what makes the RKS. fc30: Full Combos short of Phi. x30: Full Combos one Good short of Phi
// (900000 * (n - 0.35) / n + 100000). ct30: charts above the RKS that would count once raised
export function listOf(
  kind: ListKind,
  ranking: RankingResult,
  notes: (chart: ChartMetric) => number | undefined,
): { phi: ChartMetric[]; rows: ChartMetric[] } {
  if (kind === "b30") return { phi: ranking.phi, rows: ranking.charts };
  if (kind === "fc30")
    return { phi: [], rows: ranking.charts.filter((c) => c.fc && c.score < 1_000_000) };
  if (kind === "x30")
    return {
      phi: [],
      rows: ranking.charts.filter((chart) => {
        const n = notes(chart);
        return n !== undefined && Math.abs(chart.score - Math.round(1_000_000 - 315_000 / n)) <= 2;
      }),
    };
  const best = new Set(ranking.best.map((chart) => chart.key));
  return {
    phi: [],
    rows: ranking.charts
      .filter(
        (c) =>
          !best.has(c.key) &&
          c.constant > ranking.rankingScore &&
          c.accuracy >= 70 &&
          c.accuracy < 100,
      )
      .sort((a, b) => b.constant - a.constant || a.accuracy - b.accuracy),
  };
}

// population standard deviation, and how many values fall in each tenth from the lowest to the highest
export function spread(values: number[]) {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const sd = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const bins = Array<number>(10).fill(0);
  for (const value of values)
    bins[high > low ? Math.min(9, Math.floor(((value - low) / (high - low)) * 10)) : 0]!++;
  return { mean, sd, bins };
}

export const SKILLS = [
  "taps",
  "holds",
  "flicks",
  "drags",
  "chords",
  "speed",
  "stamina",
  "reading",
] as const;
export type Skill = (typeof SKILLS)[number];

export interface SkillScore {
  skill: Skill;
  score: number | undefined;
  best?: ChartMetric;
  worst?: ChartMetric;
}

// how much better than their usual accuracy at that constant a player does on charts heavy in each skill.
// `weight` is how heavy a chart is in it, 0 to 1; the 1.5 shrinks scores built on few charts towards zero
export function skillProfile(
  charts: readonly ChartMetric[],
  weight: (chart: ChartMetric, skill: Skill) => number | undefined,
): SkillScore[] {
  const baseline = constantModel(charts);
  const residuals = charts.flatMap((chart) => {
    const expected = chart.accuracy >= 70 ? baseline(chart.constant) : undefined;
    return expected === undefined
      ? []
      : [{ chart, residual: Math.max(-4, Math.min(4, chart.accuracy - expected)) }];
  });
  return SKILLS.map((skill) => {
    let weights = 0;
    let sum = 0;
    let best: { chart: ChartMetric; value: number } | undefined;
    let worst: typeof best;
    for (const { chart, residual } of residuals) {
      const w = weight(chart, skill);
      if (!w) continue;
      weights += w;
      sum += w * residual;
      if (!best || w * residual > best.value) best = { chart, value: w * residual };
      if (!worst || w * residual < worst.value) worst = { chart, value: w * residual };
    }
    return weights < 3
      ? { skill, score: undefined }
      : { skill, score: sum / (1.5 + weights), best: best?.chart, worst: worst?.chart };
  });
}

// cosine similarity of how two charts are built (chartSimilarity.ts)
export type SimilarityFn = (keyA: string, keyB: string) => number | undefined;

// a played chart weighs similarity^power × a Gaussian of the constant gap (band wide)
const STYLE = {
  power: 2,
  band: 1.5,
  // weight of "no difference" the evidence must outweigh, so a lone lookalike only nudges the estimate
  prior: 1.5,
  // max accuracy points one record can move the estimate, so one bad day doesn't dominate
  cap: 4,
  // the closest played chart is only named when at least this similar
  nameAt: 0.4,
};

interface Prediction {
  accuracy: number;
  similarTo?: ChartMetric;
}

// baseline from constantModel, then corrected by how the player did against it on charts built like this one
// (a weighted mean of those residuals, shrunk towards zero)
function skillModel(
  charts: readonly ChartMetric[],
  similarity?: SimilarityFn,
): (chart: ChartMetric) => Prediction | undefined {
  const baseline = constantModel(charts);
  const residuals = similarity
    ? charts.flatMap((chart) => {
        const expected = chart.accuracy > 0 ? baseline(chart.constant) : undefined;
        if (expected === undefined) return [];
        const residual = Math.max(-STYLE.cap, Math.min(STYLE.cap, chart.accuracy - expected));
        return [{ chart, residual }];
      })
    : [];
  return (chart) => {
    const base = baseline(chart.constant);
    if (base === undefined) return undefined;
    let weights = 0,
      sum = 0,
      closest: ChartMetric | undefined,
      closestWeight = 0;
    for (const { chart: other, residual } of residuals) {
      if (other.key === chart.key) continue;
      const sim = similarity!(chart.key, other.key);
      if (sim === undefined || sim <= 0) continue;
      const weight =
        sim ** STYLE.power * Math.exp(-(((other.constant - chart.constant) / STYLE.band) ** 2));
      weights += weight;
      sum += weight * residual;
      if (sim >= STYLE.nameAt && weight > closestWeight) [closest, closestWeight] = [other, weight];
    }
    return {
      accuracy: Math.max(0, Math.min(100, base + sum / (STYLE.prior + weights))),
      similarTo: closest,
    };
  };
}

export interface TargetSuggestion extends GoalCandidate {
  // their current accuracy if already higher, undefined without enough data
  expectedAccuracy?: number;
  // likely: expected ≥ needed, stretch: needs up to STRETCH points more than expected
  reach: "likely" | "stretch";
  isNew: boolean;
  similarTo?: ChartMetric;
}

const STRETCH = 1.5;
const LIMIT = 12;
const MAX_NEW = 4;

// a never played song is offered once: at its most achievable difficulty with chart similarity, else at the one
// whose constant is nearest their RKS
export function targetSuggestions(
  result: RankingResult,
  targetRanking: number,
  { similarity }: { similarity?: SimilarityFn } = {},
): TargetSuggestion[] {
  const predict = skillModel(result.charts, similarity);
  const played = new Set(result.charts.map((chart) => chart.key));
  const playedSongs = new Set(result.charts.map((chart) => canonicalSongId(chart.songId)));
  const rated = goalCandidates(result, targetRanking).flatMap(
    (candidate): (TargetSuggestion & { margin: number })[] => {
      const isNew = !played.has(candidate.key);
      const predicted = predict(candidate);
      const expectedAccuracy =
        predicted === undefined
          ? undefined
          : Math.max(predicted.accuracy, isNew ? 0 : candidate.accuracy);
      // without a model, rank by how big a jump is needed
      const margin =
        expectedAccuracy === undefined
          ? -(candidate.targetAccuracy - candidate.accuracy) / 100
          : expectedAccuracy - candidate.targetAccuracy;
      if (expectedAccuracy !== undefined && margin < -STRETCH) return [];
      return [
        {
          ...candidate,
          expectedAccuracy,
          reach: margin >= 0 || expectedAccuracy === undefined ? "likely" : "stretch",
          isNew,
          similarTo: predicted?.similarTo,
          margin,
        },
      ];
    },
  );
  const nearestNew = new Map<string, (typeof rated)[number]>();
  for (const suggestion of rated) {
    const song = canonicalSongId(suggestion.songId);
    if (playedSongs.has(song)) continue;
    const kept = nearestNew.get(song);
    const better = !kept
      ? true
      : similarity && suggestion.expectedAccuracy !== undefined
        ? suggestion.margin > kept.margin // knowing how the charts are built: the most achievable difficulty
        : Math.abs(suggestion.constant - result.rankingScore) <
          Math.abs(kept.constant - result.rankingScore);
    if (better) nearestNew.set(song, suggestion);
  }
  let newCount = 0;
  return (
    rated
      .filter(
        (suggestion) =>
          playedSongs.has(canonicalSongId(suggestion.songId)) ||
          nearestNew.get(canonicalSongId(suggestion.songId)) === suggestion,
      )
      // charts already played (stretches included) come before new ones
      .sort(
        (a, b) =>
          Number(a.isNew) - Number(b.isNew) ||
          b.margin - a.margin ||
          a.targetAccuracy - b.targetAccuracy ||
          order(a, b),
      )
      .filter((suggestion) => !suggestion.isNew || newCount++ < MAX_NEW)
      .slice(0, LIMIT)
      .map(({ margin: _margin, ...suggestion }) => suggestion)
  );
}
