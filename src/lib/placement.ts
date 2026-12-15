import type { MediaItem } from "../types";

export type PlacementOutcome = "target_win" | "target_loss" | "draw";

export interface PlacementSnapshot {
  low: number;
  high: number;
  step: number;
  matchId: string;
}

export interface PlacementSession {
  targetId: string;
  sortedPeerIds: string[];
  low: number;
  high: number;
  step: number;
  estimatedTotal: number;
  history: PlacementSnapshot[];
}

export function createPlacementSession(
  targetId: string,
  collectionItems: MediaItem[],
): PlacementSession | null {
  const peers = collectionItems
    .filter((item) => item.id !== targetId)
    .sort((a, b) => b.elo - a.elo);
  if (peers.length === 0) return null;

  return {
    targetId,
    sortedPeerIds: peers.map((item) => item.id),
    low: 0,
    high: peers.length - 1,
    step: 1,
    estimatedTotal: Math.max(1, Math.ceil(Math.log2(peers.length + 1))),
    history: [],
  };
}

export function getPlacementMidIndex(session: PlacementSession): number | null {
  if (session.low > session.high) return null;
  return Math.floor((session.low + session.high) / 2);
}

export function getPlacementOpponentId(session: PlacementSession): string | null {
  const mid = getPlacementMidIndex(session);
  if (mid === null) return null;
  return session.sortedPeerIds[mid] ?? null;
}

export function advancePlacement(
  session: PlacementSession,
  outcome: PlacementOutcome,
  matchId: string,
): PlacementSession {
  const mid = getPlacementMidIndex(session);
  if (mid === null) return session;

  const snapshot: PlacementSnapshot = {
    low: session.low,
    high: session.high,
    step: session.step,
    matchId,
  };

  let nextLow = session.low;
  let nextHigh = session.high;

  if (outcome === "target_win") {
    nextHigh = mid - 1;
  } else if (outcome === "target_loss") {
    nextLow = mid + 1;
  } else {
    // Draw converges directly at the opponent's slot
    nextLow = mid;
    nextHigh = mid - 1;
  }

  return {
    ...session,
    low: nextLow,
    high: nextHigh,
    step: session.step + 1,
    history: [...session.history, snapshot],
  };
}

export function undoPlacementStep(
  session: PlacementSession,
): { nextSession: PlacementSession; matchId: string } | null {
  if (session.history.length === 0) return null;
  const last = session.history[session.history.length - 1];
  return {
    matchId: last.matchId,
    nextSession: {
      ...session,
      low: last.low,
      high: last.high,
      step: last.step,
      history: session.history.slice(0, -1),
    },
  };
}

export function computeCalibratedElo(
  session: PlacementSession,
  itemsById: Map<string, MediaItem>,
): { elo: number; rank: number } {
  const peers = session.sortedPeerIds
    .map((id) => itemsById.get(id))
    .filter((item): item is MediaItem => Boolean(item));

  if (peers.length === 0) {
    return { elo: 1000, rank: 1 };
  }

  const insertIndex = Math.max(0, Math.min(peers.length, session.low));
  let elo: number;

  if (insertIndex === 0) {
    elo = peers[0].elo + 25;
  } else if (insertIndex >= peers.length) {
    elo = Math.max(100, peers[peers.length - 1].elo - 25);
  } else {
    const above = peers[insertIndex - 1];
    const below = peers[insertIndex];
    elo = Math.max(100, Math.round((above.elo + below.elo) / 2));
  }

  // Compute true leaderboard rank against live post-duel peer ELOs so the
  // completion card always matches the actual collection ranking.
  const rank = 1 + peers.filter((peer) => peer.elo > elo).length;
  return { elo, rank };
}
