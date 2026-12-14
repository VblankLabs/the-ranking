import { describe, expect, it } from "vitest";
import type { MediaItem } from "../types";
import {
  advancePlacement,
  computeCalibratedElo,
  createPlacementSession,
  getPlacementOpponentId,
  undoPlacementStep,
} from "./placement";

function makeItem(id: string, elo: number): MediaItem {
  return {
    id,
    title: id,
    imageUrl: "",
    mediaType: "movie",
    collectionId: "c1",
    elo,
    wins: 0,
    losses: 0,
    draws: 0,
    metadata: {},
    createdAt: 0,
  };
}

describe("binary placement calibration", () => {
  const peers = [
    makeItem("p1", 1400),
    makeItem("p2", 1300),
    makeItem("p3", 1200),
    makeItem("p4", 1100),
    makeItem("p5", 1000),
  ];
  const target = makeItem("new", 1000);
  const all = [...peers, target];
  const byId = new Map(all.map((i) => [i.id, i]));

  it("places a dominant new item at rank #1 above top ELO", () => {
    let session = createPlacementSession("new", all)!;
    let step = 0;
    while (getPlacementOpponentId(session) !== null) {
      session = advancePlacement(session, "target_win", `m-${step++}`);
    }
    const result = computeCalibratedElo(session, byId);
    expect(result.rank).toBe(1);
    expect(result.elo).toBe(1425);
  });

  it("places a weak new item at the bottom below lowest ELO", () => {
    let session = createPlacementSession("new", all)!;
    let step = 0;
    while (getPlacementOpponentId(session) !== null) {
      session = advancePlacement(session, "target_loss", `m-${step++}`);
    }
    const result = computeCalibratedElo(session, byId);
    expect(result.rank).toBe(6);
    expect(result.elo).toBe(975);
  });

  it("places an item accurately between neighbors and supports undo", () => {
    let session = createPlacementSession("new", all)!;
    // First opponent is mid=2 -> p3 (1200). Target beats p3 -> upper half [0..1]
    expect(getPlacementOpponentId(session)).toBe("p3");
    session = advancePlacement(session, "target_win", "m1");
    // Next opponent is mid=0 -> p1 (1400). Target loses to p1 -> [1..1]
    expect(getPlacementOpponentId(session)).toBe("p1");
    session = advancePlacement(session, "target_loss", "m2");
    // Undo m2 -> should return to p1
    const undone = undoPlacementStep(session)!;
    expect(undone.matchId).toBe("m2");
    expect(getPlacementOpponentId(undone.nextSession)).toBe("p1");

    // Replay: lose to p1, beat p2 -> between p1 (1400) and p2 (1300)
    session = advancePlacement(undone.nextSession, "target_loss", "m2b");
    expect(getPlacementOpponentId(session)).toBe("p2");
    session = advancePlacement(session, "target_win", "m3");
    expect(getPlacementOpponentId(session)).toBeNull();

    const result = computeCalibratedElo(session, byId);
    expect(result.rank).toBe(2);
    expect(result.elo).toBe(1350);
  });
});
