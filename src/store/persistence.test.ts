import { beforeEach, describe, expect, it } from "vitest";
import type { Collection, EloMatch, MediaItem } from "../types";
import { normalizePersistedState } from "./persistence";
import { useStore } from "./useStore";

const collection: Collection = {
  id: "c1",
  name: "Collection",
  mediaType: "custom",
  description: "",
  createdAt: 1,
};

const match: EloMatch = {
  id: "m1",
  winnerId: "i1",
  loserId: "i2",
  winnerTitle: "One",
  loserTitle: "Two",
  winnerEloBefore: 1000,
  loserEloBefore: 1000,
  winnerEloAfter: 1016,
  loserEloAfter: 984,
  timestamp: 2,
};

function legacyItem(id: string): MediaItem & { matchHistory: EloMatch[] } {
  return {
    id,
    title: id,
    imageUrl: "",
    mediaType: "custom",
    collectionId: "c1",
    elo: 1000,
    wins: 0,
    losses: 0,
    draws: 0,
    metadata: {},
    createdAt: 1,
    matchHistory: [match],
  };
}

describe("persisted state migration", () => {
  it("deduplicates legacy per-item histories into global matches and migrates v2 to v3", () => {
    const result = normalizePersistedState({
      collections: [collection],
      items: [legacyItem("i1"), legacyItem("i2")],
      eloKFactor: 32,
      tmdbApiKey: "must-not-survive",
    });
    expect(result.matches).toEqual([match]);
    expect(result.items[0]).not.toHaveProperty("matchHistory");
    expect(result).not.toHaveProperty("tmdbApiKey");
    expect(["es", "en"]).toContain(result.language);
    expect(result.gameApiProvider).toBe("igdb");
  });

  it("rejects malformed backups", () => {
    expect(() => normalizePersistedState({ collections: [] })).toThrow();
  });

  it("drops items whose collection does not exist", () => {
    const result = normalizePersistedState({
      collections: [],
      items: [legacyItem("orphan")],
      matches: [],
      eloKFactor: 1000,
    });
    expect(result.items).toEqual([]);
    expect(result.eloKFactor).toBe(128);
  });
});

describe("store undoMatch & deleteItem", () => {
  beforeEach(() => {
    useStore.getState().clearAllData();
  });

  it("reverts ELO and W-D-L cleanly on undoMatch for wins and draws", () => {
    const store = useStore.getState();
    const col = store.addCollection("Movies", "movie");
    const a = store.addItem({
      title: "A",
      imageUrl: "",
      mediaType: "movie",
      collectionId: col.id,
      metadata: {},
    });
    const b = store.addItem({
      title: "B",
      imageUrl: "",
      mediaType: "movie",
      collectionId: col.id,
      metadata: {},
    });

    const m1 = useStore.getState().recordMatch(a.id, b.id);
    const m2 = useStore.getState().recordDraw(a.id, b.id);

    expect(useStore.getState().matches).toHaveLength(2);
    expect(useStore.getState().undoMatch(m2.id)).toBe(true);
    expect(useStore.getState().getItem(a.id)?.draws).toBe(0);
    expect(useStore.getState().getItem(b.id)?.draws).toBe(0);

    expect(useStore.getState().undoMatch(m1.id)).toBe(true);
    expect(useStore.getState().matches).toHaveLength(0);
    expect(useStore.getState().getItem(a.id)?.elo).toBe(1000);
    expect(useStore.getState().getItem(b.id)?.elo).toBe(1000);
    expect(useStore.getState().getItem(a.id)?.wins).toBe(0);
    expect(useStore.getState().getItem(b.id)?.losses).toBe(0);
  });

  it("removes orphan matches when deleting an item while preserving peer ELO", () => {
    const store = useStore.getState();
    const col = store.addCollection("Games", "game");
    const a = store.addItem({
      title: "A",
      imageUrl: "",
      mediaType: "game",
      collectionId: col.id,
      metadata: {},
    });
    const b = store.addItem({
      title: "B",
      imageUrl: "",
      mediaType: "game",
      collectionId: col.id,
      metadata: {},
    });

    useStore.getState().recordMatch(a.id, b.id);
    const aEloBeforeDelete = useStore.getState().getItem(a.id)!.elo;

    useStore.getState().deleteItem(b.id);
    expect(useStore.getState().getItem(b.id)).toBeUndefined();
    expect(useStore.getState().matches).toHaveLength(0);
    expect(useStore.getState().getItem(a.id)?.elo).toBe(aEloBeforeDelete);
  });

  it("syncs renamed item titles across recorded match history", () => {
    const store = useStore.getState();
    const col = store.addCollection("Cinema", "movie");
    const a = store.addItem({
      title: "Old Title A",
      imageUrl: "",
      mediaType: "movie",
      collectionId: col.id,
      metadata: {},
    });
    const b = store.addItem({
      title: "Old Title B",
      imageUrl: "",
      mediaType: "movie",
      collectionId: col.id,
      metadata: {},
    });

    useStore.getState().recordMatch(a.id, b.id);
    useStore.getState().recordDraw(a.id, b.id);
    useStore.getState().updateItem(a.id, { title: "New Title A" });

    const matches = useStore.getState().matches;
    expect(matches).toHaveLength(2);
    expect(matches[0].itemATitle).toBe("New Title A");
    expect(matches[0].winnerTitle).toBe("New Title A");
    expect(matches[1].winnerTitle).toBe("New Title A");
    expect(matches[1].loserTitle).toBe("Old Title B");
  });
});
