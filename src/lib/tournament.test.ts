import { describe, expect, it } from "vitest";
import type { MediaItem } from "../types";
import {
  buildSeedOrder,
  createTournament,
  getActiveTournamentMatch,
  getAvailableBracketSizes,
  recordTournamentWinner,
} from "./tournament";

function makeItems(count: number): MediaItem[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `item-${i + 1}`,
    title: `Item ${i + 1}`,
    imageUrl: "",
    mediaType: "game",
    collectionId: "c1",
    elo: 1500 - i * 20,
    wins: 0,
    losses: 0,
    draws: 0,
    metadata: {},
    createdAt: i,
  }));
}

describe("tournament bracket engine", () => {
  it("computes available bracket sizes from collection size", () => {
    expect(getAvailableBracketSizes(3)).toEqual([]);
    expect(getAvailableBracketSizes(4)).toEqual([4]);
    expect(getAvailableBracketSizes(12)).toEqual([4, 8]);
    expect(getAvailableBracketSizes(40)).toEqual([4, 8, 16, 32]);
  });

  it("places top two seeds on opposite halves of the bracket", () => {
    const order = buildSeedOrder(8);
    expect(order).toEqual([0, 7, 3, 4, 1, 6, 2, 5]);
    // Seed 0 (#1) in first half, Seed 1 (#2) in second half
    expect(order.slice(0, 4)).toContain(0);
    expect(order.slice(4, 8)).toContain(1);
  });

  it("plays through a full 8-item tournament to crown a champion", () => {
    const items = makeItems(8);
    let state = createTournament(items, 8, "elo")!;
    expect(state.rounds).toHaveLength(3);
    expect(state.totalMatches).toBe(7);

    // Always let itemA win
    let played = 0;
    while (!state.championId) {
      const active = getActiveTournamentMatch(state)!;
      expect(active.itemAId).toBeTruthy();
      expect(active.itemBId).toBeTruthy();
      state = recordTournamentWinner(state, active.itemAId!);
      played += 1;
    }

    expect(played).toBe(7);
    expect(state.completedMatches).toBe(7);
    expect(state.championId).toBe("item-1");
  });
});
