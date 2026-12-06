import { describe, expect, it } from "vitest";
import type { EloMatch, MediaItem } from "../types";
import {
  INITIAL_ELO,
  calculateElo,
  chooseMatchup,
  getExpectedScore,
  getRankingMaturity,
  getTotalMatches,
} from "./elo";

function item(id: string, elo = INITIAL_ELO, wins = 0, losses = 0, draws = 0): MediaItem {
  return {
    id,
    title: id,
    imageUrl: "",
    mediaType: "custom",
    collectionId: "collection",
    elo,
    wins,
    losses,
    draws,
    metadata: {},
    createdAt: 0,
  };
}

describe("ELO engine", () => {
  it("returns complementary expected scores", () => {
    const scoreA = getExpectedScore(1200, 1000);
    const scoreB = getExpectedScore(1000, 1200);
    expect(scoreA + scoreB).toBeCloseTo(1, 10);
  });

  it("moves winner and loser ratings in opposite directions", () => {
    const result = calculateElo(1000, 1000, 1, 32, 20, 20);
    expect(result.newA).toBeGreaterThan(1000);
    expect(result.newB).toBeLessThan(1000);
    expect(Math.abs(result.deltaA + result.deltaB)).toBeLessThanOrEqual(1);
  });

  it("counts draws as matches", () => {
    expect(getTotalMatches({ wins: 3, losses: 2, draws: 4 })).toBe(9);
  });

  it("avoids an immediate repeated matchup when alternatives exist", () => {
    const items = [item("a"), item("b"), item("c")];
    const recent: EloMatch[] = [
      {
        id: "m1",
        result: "win",
        itemAId: "a",
        itemBId: "b",
        winnerId: "a",
        loserId: "b",
        winnerTitle: "a",
        loserTitle: "b",
        winnerEloBefore: 1000,
        loserEloBefore: 1000,
        winnerEloAfter: 1016,
        loserEloAfter: 984,
        timestamp: 1,
      },
    ];
    const selected = chooseMatchup(items, recent, () => 0.3);
    expect(selected).not.toBeNull();
    expect(new Set(selected?.map((entry) => entry.id))).not.toEqual(new Set(["a", "b"]));
  });

  it("selects matchups quickly even for large collections", () => {
    const items = Array.from({ length: 500 }, (_, i) =>
      item(`item-${i}`, 900 + (i % 300), i % 5, i % 3),
    );
    const start = performance.now();
    const pair = chooseMatchup(items, [], () => 0.42);
    const elapsedMs = performance.now() - start;

    expect(pair).not.toBeNull();
    expect(pair?.[0].id).not.toBe(pair?.[1].id);
    expect(elapsedMs).toBeLessThan(100);
  });

  it("computes ranking maturity from provisional to mature", () => {
    const fresh = [item("a"), item("b"), item("c"), item("d")];
    expect(getRankingMaturity(fresh).level).toBe("provisional");
    expect(getRankingMaturity(fresh).percentage).toBe(0);

    const mature = [
      item("a", 1200, 4, 1),
      item("b", 1100, 3, 2),
      item("c", 950, 2, 3),
      item("d", 850, 1, 4),
    ];
    const result = getRankingMaturity(mature);
    expect(result.level).toBe("mature");
    expect(result.percentage).toBe(100);
    expect(result.recommendedRemaining).toBe(0);
  });
});
