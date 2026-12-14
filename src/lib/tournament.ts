import type { MediaItem } from "../types";

export type BracketSize = 4 | 8 | 16 | 32;
export type TournamentSeeding = "elo" | "random";

export interface TournamentMatch {
  id: string;
  roundIndex: number;
  matchIndex: number;
  itemAId: string | null;
  itemBId: string | null;
  winnerId: string | null;
}

export interface TournamentState {
  size: BracketSize;
  rounds: TournamentMatch[][];
  activeRound: number;
  activeMatch: number;
  championId: string | null;
  totalMatches: number;
  completedMatches: number;
}

export function getAvailableBracketSizes(itemCount: number): BracketSize[] {
  const sizes: BracketSize[] = [4, 8, 16, 32];
  return sizes.filter((size) => size <= itemCount);
}

/**
 * Generates standard tournament seeding order so #1 and #2 can only meet in the final.
 * Example for 8: [0, 7, 3, 4, 1, 6, 2, 5] -> (1v8), (4v5), (2v7), (3v6).
 */
export function buildSeedOrder(size: BracketSize): number[] {
  let order = [0, 1];
  while (order.length < size) {
    const nextSize = order.length * 2;
    const expanded: number[] = [];
    for (const seed of order) {
      expanded.push(seed);
      expanded.push(nextSize - 1 - seed);
    }
    order = expanded;
  }
  return order;
}

function shuffle<T>(input: T[], random: () => number): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createTournament(
  items: MediaItem[],
  size: BracketSize,
  seeding: TournamentSeeding,
  random: () => number = Math.random,
): TournamentState | null {
  if (items.length < size) return null;

  const sortedByElo = [...items].sort((a, b) => b.elo - a.elo);
  let entrants: MediaItem[];
  if (seeding === "elo") {
    const top = sortedByElo.slice(0, size);
    const seedOrder = buildSeedOrder(size);
    entrants = seedOrder.map((idx) => top[idx]);
  } else {
    entrants = shuffle(items, random).slice(0, size);
  }

  const totalRounds = Math.log2(size);
  const rounds: TournamentMatch[][] = [];

  for (let r = 0; r < totalRounds; r++) {
    const matchCount = size / Math.pow(2, r + 1);
    const roundMatches: TournamentMatch[] = [];
    for (let m = 0; m < matchCount; m++) {
      roundMatches.push({
        id: `r${r}-m${m}`,
        roundIndex: r,
        matchIndex: m,
        itemAId: r === 0 ? entrants[m * 2].id : null,
        itemBId: r === 0 ? entrants[m * 2 + 1].id : null,
        winnerId: null,
      });
    }
    rounds.push(roundMatches);
  }

  return {
    size,
    rounds,
    activeRound: 0,
    activeMatch: 0,
    championId: null,
    totalMatches: size - 1,
    completedMatches: 0,
  };
}

export function getActiveTournamentMatch(
  state: TournamentState,
): TournamentMatch | null {
  if (state.championId) return null;
  return state.rounds[state.activeRound]?.[state.activeMatch] ?? null;
}

export function recordTournamentWinner(
  state: TournamentState,
  winnerId: string,
): TournamentState {
  const current = getActiveTournamentMatch(state);
  if (!current) return state;
  if (winnerId !== current.itemAId && winnerId !== current.itemBId) {
    return state;
  }

  const nextRounds = state.rounds.map((round) =>
    round.map((match) => ({ ...match })),
  );

  nextRounds[state.activeRound][state.activeMatch].winnerId = winnerId;

  const isFinal = state.activeRound === nextRounds.length - 1;
  if (isFinal) {
    return {
      ...state,
      rounds: nextRounds,
      championId: winnerId,
      completedMatches: state.completedMatches + 1,
    };
  }

  // Propagate winner into next round slot
  const nextRoundIdx = state.activeRound + 1;
  const targetMatchIdx = Math.floor(state.activeMatch / 2);
  const targetMatch = nextRounds[nextRoundIdx][targetMatchIdx];
  if (state.activeMatch % 2 === 0) {
    targetMatch.itemAId = winnerId;
  } else {
    targetMatch.itemBId = winnerId;
  }

  const hasMoreInRound = state.activeMatch + 1 < nextRounds[state.activeRound].length;
  return {
    ...state,
    rounds: nextRounds,
    activeRound: hasMoreInRound ? state.activeRound : nextRoundIdx,
    activeMatch: hasMoreInRound ? state.activeMatch + 1 : 0,
    completedMatches: state.completedMatches + 1,
  };
}
