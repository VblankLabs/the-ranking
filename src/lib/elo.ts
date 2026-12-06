import type { EloMatch, MediaItem } from "../types";

export const INITIAL_ELO = 1000;
export const MATCH_HISTORY_LIMIT = 5000;

const MIN_K_FACTOR = 8;
const MAX_K_FACTOR = 128;
const RATING_FLOOR = 100;
const CANDIDATE_POOL_LIMIT = 60;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getExpectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

export function getTotalMatches(
  item: Pick<MediaItem, "wins" | "losses" | "draws">,
): number {
  return (item.wins ?? 0) + (item.losses ?? 0) + (item.draws ?? 0);
}

export function getEffectiveKFactor(
  baseKFactor: number,
  matchCountA: number,
  matchCountB: number,
): number {
  const base = clamp(Math.round(baseKFactor), MIN_K_FACTOR, MAX_K_FACTOR);
  const averageMatches = (matchCountA + matchCountB) / 2;

  if (averageMatches < 4) return clamp(Math.round(base * 1.75), MIN_K_FACTOR, MAX_K_FACTOR);
  if (averageMatches < 10) return clamp(Math.round(base * 1.45), MIN_K_FACTOR, MAX_K_FACTOR);
  if (averageMatches < 20) return clamp(Math.round(base * 1.2), MIN_K_FACTOR, MAX_K_FACTOR);
  if (averageMatches > 80) return clamp(Math.round(base * 0.85), MIN_K_FACTOR, MAX_K_FACTOR);
  if (averageMatches > 40) return clamp(Math.round(base * 0.95), MIN_K_FACTOR, MAX_K_FACTOR);

  return base;
}

export function calculateElo(
  ratingA: number,
  ratingB: number,
  resultA: number = 1, // 1 for win, 0 for loss, 0.5 for draw
  kFactor: number = 32,
  matchCountA: number = 0,
  matchCountB: number = 0,
): { newA: number; newB: number; deltaA: number; deltaB: number; effectiveK: number } {
  const safeResultA = clamp(resultA, 0, 1);
  const effectiveK = getEffectiveKFactor(kFactor, matchCountA, matchCountB);
  const expectedA = getExpectedScore(ratingA, ratingB);
  const expectedB = getExpectedScore(ratingB, ratingA);

  const resultB = 1 - safeResultA;

  const newA = Math.max(
    RATING_FLOOR,
    Math.round(ratingA + effectiveK * (safeResultA - expectedA)),
  );
  const newB = Math.max(
    RATING_FLOOR,
    Math.round(ratingB + effectiveK * (resultB - expectedB)),
  );

  return {
    newA,
    newB,
    deltaA: newA - ratingA,
    deltaB: newB - ratingB,
    effectiveK,
  };
}

export function getEloTier(elo: number): {
  label: "S" | "A" | "B" | "C" | "D" | "F";
  color: string;
} {
  if (elo >= 1400) return { label: "S", color: "#e8a045" };
  if (elo >= 1200) return { label: "A", color: "#4a9eff" };
  if (elo >= 1100) return { label: "B", color: "#22c55e" };
  if (elo >= 1000) return { label: "C", color: "#94a3b8" };
  if (elo >= 900) return { label: "D", color: "#f43f5e" };
  return { label: "F", color: "#6b7280" };
}

export function getWinProbability(
  challengerElo: number,
  opponentElo: number,
): number {
  return Math.round(getExpectedScore(challengerElo, opponentElo) * 100);
}

export interface RankingMaturity {
  percentage: number;
  level: "provisional" | "stabilizing" | "mature";
  recommendedRemaining: number;
  targetMatchesPerItem: number;
}

export function getRankingMaturity(items: MediaItem[]): RankingMaturity {
  if (items.length < 2) {
    return {
      percentage: 0,
      level: "provisional",
      recommendedRemaining: 0,
      targetMatchesPerItem: 0,
    };
  }

  const targetPerItem = Math.max(3, Math.ceil(Math.log2(items.length)) + 1);
  let covered = 0;
  let cappedSum = 0;
  let missingParticipations = 0;

  for (const item of items) {
    const count = getTotalMatches(item);
    if (count > 0) covered += 1;
    const capped = Math.min(count, targetPerItem);
    cappedSum += capped;
    missingParticipations += targetPerItem - capped;
  }

  const coverageRatio = covered / items.length;
  const depthRatio = cappedSum / (items.length * targetPerItem);
  const percentage = Math.round((coverageRatio * 0.35 + depthRatio * 0.65) * 100);
  const recommendedRemaining = Math.ceil(missingParticipations / 2);

  const level: RankingMaturity["level"] =
    percentage >= 80 ? "mature" : percentage >= 40 ? "stabilizing" : "provisional";

  return {
    percentage: clamp(percentage, 0, 100),
    level,
    recommendedRemaining,
    targetMatchesPerItem: targetPerItem,
  };
}

function pairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}::${idB}` : `${idB}::${idA}`;
}

function buildRecentPairIndex(matches: EloMatch[]): Map<string, number> {
  const index = new Map<string, number>();
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    const a = match.itemAId ?? (match.winnerId !== "draw" ? match.winnerId : undefined);
    const b = match.itemBId ?? (match.loserId !== "draw" ? match.loserId : undefined);
    if (!a || !b) continue;
    const key = pairKey(a, b);
    if (!index.has(key)) {
      index.set(key, i);
    }
  }
  return index;
}

function getRecentHeadToHeadPenalty(
  itemA: MediaItem,
  itemB: MediaItem,
  recentPairs: Map<string, number>,
): number {
  const recentIndex = recentPairs.get(pairKey(itemA.id, itemB.id));
  if (recentIndex === undefined) return 1;
  if (recentIndex < 3) return 0.16;
  if (recentIndex < 8) return 0.35;
  if (recentIndex < 16) return 0.65;
  return 0.85;
}

function scoreMatchup(
  itemA: MediaItem,
  itemB: MediaItem,
  collectionAverage: number,
  recentPairs: Map<string, number>,
): number {
  const matchesA = getTotalMatches(itemA);
  const matchesB = getTotalMatches(itemB);
  const averagePairMatches = (matchesA + matchesB) / 2;
  const leastPlayedMatches = Math.min(matchesA, matchesB);
  const ratingGap = Math.abs(itemA.elo - itemB.elo);

  const exposureBoost =
    1 + clamp((collectionAverage - leastPlayedMatches) / Math.max(4, collectionAverage + 1), 0, 1.4);
  const lowVolumeBoost = 1 / Math.pow(1 + averagePairMatches, 0.32);
  const competitiveFit = 1 / (1 + Math.pow(ratingGap / 260, 2));
  const repeatPenalty = getRecentHeadToHeadPenalty(itemA, itemB, recentPairs);

  return Math.max(0.0001, exposureBoost * lowVolumeBoost * competitiveFit * repeatPenalty);
}

function pickWeightedIndex(weights: number[], random: () => number): number {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) return Math.floor(random() * weights.length);

  let cursor = random() * total;
  for (let i = 0; i < weights.length; i++) {
    cursor -= weights[i];
    if (cursor <= 0) return i;
  }

  return weights.length - 1;
}

function selectCandidatePool(items: MediaItem[], random: () => number): MediaItem[] {
  if (items.length <= CANDIDATE_POOL_LIMIT) return items;

  // Half least-played items for fast convergence, half random sample for variety
  const sortedByMatches = [...items].sort(
    (a, b) => getTotalMatches(a) - getTotalMatches(b),
  );
  const half = Math.floor(CANDIDATE_POOL_LIMIT / 2);
  const pool = sortedByMatches.slice(0, half);
  const remaining = sortedByMatches.slice(half);

  for (let i = 0; i < CANDIDATE_POOL_LIMIT - half && remaining.length > 0; i++) {
    const pickIdx = Math.floor(random() * remaining.length);
    pool.push(remaining[pickIdx]);
    remaining[pickIdx] = remaining[remaining.length - 1];
    remaining.pop();
  }
  return pool;
}

export function chooseMatchup(
  items: MediaItem[],
  matches: EloMatch[] = [],
  random: () => number = Math.random,
): [MediaItem, MediaItem] | null {
  if (items.length < 2) return null;

  const pool = selectCandidatePool(items, random);
  const collectionAverage =
    items.reduce((sum, item) => sum + getTotalMatches(item), 0) / items.length;
  const recentPairs = buildRecentPairIndex(matches);

  const pairs: Array<[MediaItem, MediaItem]> = [];
  const weights: number[] = [];

  for (let i = 0; i < pool.length - 1; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      const itemA = pool[i];
      const itemB = pool[j];
      pairs.push([itemA, itemB]);
      weights.push(scoreMatchup(itemA, itemB, collectionAverage, recentPairs));
    }
  }

  const [itemA, itemB] = pairs[pickWeightedIndex(weights, random)];
  return random() < 0.5 ? [itemA, itemB] : [itemB, itemA];
}
