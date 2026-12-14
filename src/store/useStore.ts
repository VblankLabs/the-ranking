import { create } from "zustand";
import { isTauri } from "@tauri-apps/api/core";
import { createJSONStorage, persist } from "zustand/middleware";
import type {
  Collection,
  EloMatch,
  GameApiProvider,
  Language,
  MediaItem,
  MediaType,
  ThemeMode,
} from "../types";
import {
  INITIAL_ELO,
  MATCH_HISTORY_LIMIT,
  calculateElo,
  chooseMatchup,
  getTotalMatches,
} from "../lib/elo";
import { cleanupUnusedCovers, deleteCoverFile } from "../lib/api/covers";
import {
  appStateStorage,
  DATA_VERSION,
  detectDefaultLanguage,
  type ExportedAppData,
  migratePersistedState,
  normalizePersistedState,
  type PersistedAppState,
  STORE_NAME,
} from "./persistence";

const uuidv4 = () => crypto.randomUUID();

type NewMediaItemInput = Omit<
  MediaItem,
  "id" | "createdAt" | "elo" | "wins" | "losses" | "draws"
> & { id?: string };

export interface AppState {
  collections: Collection[];
  items: MediaItem[];
  matches: EloMatch[];
  eloKFactor: number;
  language: Language;
  gameApiProvider: GameApiProvider;
  theme: ThemeMode;
  autoCheckUpdates: boolean;
  addCollection: (
    name: string,
    mediaType: MediaType,
    description?: string,
  ) => Collection;
  deleteCollection: (id: string) => void;
  updateCollection: (id: string, updates: Partial<Collection>) => void;
  addItem: (item: NewMediaItemInput) => MediaItem;
  addItemsBulk: (items: NewMediaItemInput[]) => MediaItem[];
  deleteItem: (id: string) => void;
  updateItem: (id: string, updates: Partial<MediaItem>) => void;
  recordMatch: (winnerId: string, loserId: string) => EloMatch;
  recordDraw: (itemAId: string, itemBId: string) => EloMatch;
  undoMatch: (matchId: string) => boolean;
  setCalibratedElo: (itemId: string, elo: number) => void;
  setEloKFactor: (k: number) => void;
  setLanguage: (language: Language) => void;
  setGameApiProvider: (provider: GameApiProvider) => void;
  setTheme: (theme: ThemeMode) => void;
  setAutoCheckUpdates: (enabled: boolean) => void;
  exportData: () => ExportedAppData;
  importData: (data: unknown) => void;
  clearAllData: () => void;
  getItemsByCollection: (collectionId: string) => MediaItem[];
  getCollection: (id: string) => Collection | undefined;
  getItem: (id: string) => MediaItem | undefined;
  getMatchesForItem: (itemId: string) => EloMatch[];
  getRandomMatchup: (collectionId: string) => [MediaItem, MediaItem] | null;
}

function requirePair(state: AppState, itemAId: string, itemBId: string) {
  if (itemAId === itemBId) throw new Error("A battle requires two different items");
  const itemA = state.items.find((item) => item.id === itemAId);
  const itemB = state.items.find((item) => item.id === itemBId);
  if (!itemA || !itemB) throw new Error("Items not found");
  if (itemA.collectionId !== itemB.collectionId) {
    throw new Error("Items from different collections cannot battle");
  }
  return [itemA, itemB] as const;
}

function matchInvolvesItem(match: EloMatch, itemId: string): boolean {
  return (
    match.itemAId === itemId ||
    match.itemBId === itemId ||
    match.winnerId === itemId ||
    match.loserId === itemId
  );
}

export const useStore = create<AppState>()(
  persist<AppState, [], [], PersistedAppState>(
    (set, get) => ({
      collections: [],
      items: [],
      matches: [],
      eloKFactor: 32,
      language: detectDefaultLanguage(),
      gameApiProvider: "igdb",
      theme: "cockpit",
      autoCheckUpdates: true,

      addCollection: (name, mediaType, description = "") => {
        const collection: Collection = {
          id: uuidv4(),
          name: name.trim(),
          mediaType,
          description: description.trim(),
          createdAt: Date.now(),
        };
        set((state) => ({ collections: [...state.collections, collection] }));
        return collection;
      },

      deleteCollection: (id) => {
        const coversToRemove = get()
          .items.filter((item) => item.collectionId === id)
          .map((item) => item.localImage)
          .filter((cover): cover is string => Boolean(cover));

        set((state) => {
          const removedIds = new Set(
            state.items
              .filter((item) => item.collectionId === id)
              .map((item) => item.id),
          );
          return {
            collections: state.collections.filter((collection) => collection.id !== id),
            items: state.items.filter((item) => item.collectionId !== id),
            matches: state.matches.filter(
              (match) =>
                !removedIds.has(match.itemAId ?? match.winnerId) &&
                !removedIds.has(match.itemBId ?? match.loserId),
            ),
          };
        });

        for (const cover of coversToRemove) {
          void deleteCoverFile(cover);
        }
      },

      updateCollection: (id, updates) =>
        set((state) => ({
          collections: state.collections.map((collection) =>
            collection.id === id ? { ...collection, ...updates, id } : collection,
          ),
        })),

      addItem: (itemData) => {
        if (!get().collections.some((collection) => collection.id === itemData.collectionId)) {
          throw new Error("Collection not found");
        }
        const item: MediaItem = {
          ...itemData,
          title: itemData.title.trim(),
          id: itemData.id ?? uuidv4(),
          elo: INITIAL_ELO,
          wins: 0,
          losses: 0,
          draws: 0,
          createdAt: Date.now(),
        };
        set((state) => ({ items: [...state.items, item] }));
        return item;
      },

      addItemsBulk: (entries) => {
        if (entries.length === 0) return [];
        const validCollectionIds = new Set(get().collections.map((c) => c.id));
        const baseTime = Date.now();
        const created: MediaItem[] = [];

        entries.forEach((entry, index) => {
          if (!validCollectionIds.has(entry.collectionId)) return;
          const title = entry.title.trim();
          if (!title) return;
          created.push({
            ...entry,
            title,
            id: entry.id ?? uuidv4(),
            elo: INITIAL_ELO,
            wins: 0,
            losses: 0,
            draws: 0,
            createdAt: baseTime + index,
          });
        });

        if (created.length > 0) {
          set((state) => ({ items: [...state.items, ...created] }));
        }
        return created;
      },

      deleteItem: (id) => {
        const target = get().items.find((item) => item.id === id);
        set((state) => ({
          items: state.items.filter((item) => item.id !== id),
          matches: state.matches.filter((match) => !matchInvolvesItem(match, id)),
        }));
        if (target?.localImage) {
          void deleteCoverFile(target.localImage);
        }
      },

      updateItem: (id, updates) =>
        set((state) => {
          const nextTitle =
            typeof updates.title === "string" ? updates.title.trim() : undefined;
          const prevItem = state.items.find((item) => item.id === id);
          const titleChanged =
            Boolean(nextTitle) && prevItem && prevItem.title !== nextTitle;

          return {
            items: state.items.map((item) =>
              item.id === id
                ? {
                    ...item,
                    ...updates,
                    ...(nextTitle ? { title: nextTitle } : {}),
                    id,
                  }
                : item,
            ),
            matches: titleChanged
              ? state.matches.map((match) => {
                  if (!matchInvolvesItem(match, id)) return match;
                  const isDraw =
                    match.result === "draw" || match.winnerId === "draw";
                  return {
                    ...match,
                    itemATitle:
                      match.itemAId === id ? nextTitle : match.itemATitle,
                    itemBTitle:
                      match.itemBId === id ? nextTitle : match.itemBTitle,
                    winnerTitle:
                      match.winnerId === id || (isDraw && match.itemAId === id)
                        ? nextTitle!
                        : match.winnerTitle,
                    loserTitle:
                      match.loserId === id || (isDraw && match.itemBId === id)
                        ? nextTitle!
                        : match.loserTitle,
                  };
                })
              : state.matches,
          };
        }),

      recordMatch: (winnerId, loserId) => {
        const state = get();
        const [winner, loser] = requirePair(state, winnerId, loserId);
        const { newA, newB, effectiveK } = calculateElo(
          winner.elo,
          loser.elo,
          1,
          state.eloKFactor,
          getTotalMatches(winner),
          getTotalMatches(loser),
        );
        const match: EloMatch = {
          id: uuidv4(),
          result: "win",
          itemAId: winnerId,
          itemBId: loserId,
          itemATitle: winner.title,
          itemBTitle: loser.title,
          winnerId,
          loserId,
          winnerTitle: winner.title,
          loserTitle: loser.title,
          winnerEloBefore: winner.elo,
          loserEloBefore: loser.elo,
          winnerEloAfter: newA,
          loserEloAfter: newB,
          effectiveK,
          timestamp: Date.now(),
        };
        set((current) => ({
          matches: [match, ...current.matches].slice(0, MATCH_HISTORY_LIMIT),
          items: current.items.map((item) => {
            if (item.id === winnerId) return { ...item, elo: newA, wins: item.wins + 1 };
            if (item.id === loserId) return { ...item, elo: newB, losses: item.losses + 1 };
            return item;
          }),
        }));
        return match;
      },

      recordDraw: (itemAId, itemBId) => {
        const state = get();
        const [itemA, itemB] = requirePair(state, itemAId, itemBId);
        const { newA, newB, effectiveK } = calculateElo(
          itemA.elo,
          itemB.elo,
          0.5,
          state.eloKFactor,
          getTotalMatches(itemA),
          getTotalMatches(itemB),
        );
        const match: EloMatch = {
          id: uuidv4(),
          result: "draw",
          itemAId,
          itemBId,
          itemATitle: itemA.title,
          itemBTitle: itemB.title,
          winnerId: "draw",
          loserId: "draw",
          winnerTitle: itemA.title,
          loserTitle: itemB.title,
          winnerEloBefore: itemA.elo,
          loserEloBefore: itemB.elo,
          winnerEloAfter: newA,
          loserEloAfter: newB,
          effectiveK,
          timestamp: Date.now(),
        };
        set((current) => ({
          matches: [match, ...current.matches].slice(0, MATCH_HISTORY_LIMIT),
          items: current.items.map((item) => {
            if (item.id === itemAId) return { ...item, elo: newA, draws: item.draws + 1 };
            if (item.id === itemBId) return { ...item, elo: newB, draws: item.draws + 1 };
            return item;
          }),
        }));
        return match;
      },

      undoMatch: (matchId) => {
        const state = get();
        const match = state.matches.find((entry) => entry.id === matchId);
        if (!match) return false;

        const isDraw = match.result === "draw" || match.winnerId === "draw";
        const itemAId = match.itemAId ?? (isDraw ? undefined : match.winnerId);
        const itemBId = match.itemBId ?? (isDraw ? undefined : match.loserId);
        if (!itemAId || !itemBId) return false;

        set((current) => ({
          matches: current.matches.filter((entry) => entry.id !== matchId),
          items: current.items.map((item) => {
            if (item.id === itemAId) {
              return {
                ...item,
                elo: match.winnerEloBefore,
                wins: isDraw ? item.wins : Math.max(0, item.wins - 1),
                draws: isDraw ? Math.max(0, item.draws - 1) : item.draws,
              };
            }
            if (item.id === itemBId) {
              return {
                ...item,
                elo: match.loserEloBefore,
                losses: isDraw ? item.losses : Math.max(0, item.losses - 1),
                draws: isDraw ? Math.max(0, item.draws - 1) : item.draws,
              };
            }
            return item;
          }),
        }));
        return true;
      },

      setCalibratedElo: (itemId, elo) =>
        set((state) => ({
          items: state.items.map((item) =>
            item.id === itemId
              ? { ...item, elo: Math.max(100, Math.round(elo)) }
              : item,
          ),
        })),

      setEloKFactor: (value) =>
        set({ eloKFactor: Math.min(128, Math.max(8, Math.round(value))) }),

      setLanguage: (language) => set({ language }),
      setGameApiProvider: (gameApiProvider) => set({ gameApiProvider }),
      setTheme: (theme) => set({ theme }),
      setAutoCheckUpdates: (autoCheckUpdates) => set({ autoCheckUpdates }),

      exportData: () => ({
        version: DATA_VERSION,
        exportedAt: new Date().toISOString(),
        collections: get().collections,
        items: get().items,
        matches: get().matches,
        eloKFactor: get().eloKFactor,
        language: get().language,
        gameApiProvider: get().gameApiProvider,
        theme: get().theme,
        autoCheckUpdates: get().autoCheckUpdates,
      }),
      importData: (data) => {
        const normalized = normalizePersistedState(data);
        set(normalized);
        const activeCovers = normalized.items
          .map((item) => item.localImage)
          .filter((cover): cover is string => Boolean(cover));
        void cleanupUnusedCovers(activeCovers);
      },
      clearAllData: () => {
        const covers = get()
          .items.map((item) => item.localImage)
          .filter((cover): cover is string => Boolean(cover));
        set({ collections: [], items: [], matches: [], eloKFactor: 32 });
        for (const cover of covers) {
          void deleteCoverFile(cover);
        }
      },

      getItemsByCollection: (collectionId) =>
        get()
          .items.filter((item) => item.collectionId === collectionId)
          .sort((a, b) => b.elo - a.elo),
      getCollection: (id) => get().collections.find((collection) => collection.id === id),
      getItem: (id) => get().items.find((item) => item.id === id),
      getMatchesForItem: (itemId) =>
        get().matches.filter((match) => matchInvolvesItem(match, itemId)),
      getRandomMatchup: (collectionId) => {
        const state = get();
        const items = state.items.filter((item) => item.collectionId === collectionId);
        return chooseMatchup(items, state.matches);
      },
    }),
    {
      name: STORE_NAME,
      version: DATA_VERSION,
      storage: createJSONStorage(() => appStateStorage),
      partialize: (state) => ({
        collections: state.collections,
        items: state.items,
        matches: state.matches,
        eloKFactor: state.eloKFactor,
        language: state.language,
        gameApiProvider: state.gameApiProvider,
        theme: state.theme,
        autoCheckUpdates: state.autoCheckUpdates,
      }),
      migrate: (persistedState) => migratePersistedState(persistedState),
      onRehydrateStorage: () => (_state, error) => {
        if (!error && isTauri()) localStorage.removeItem(STORE_NAME);
      },
    },
  ),
);
