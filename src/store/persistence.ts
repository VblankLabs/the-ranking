import { invoke, isTauri } from "@tauri-apps/api/core";
import type { StateStorage } from "zustand/middleware";
import type {
  Collection,
  EloMatch,
  GameApiProvider,
  Language,
  MediaItem,
  ThemeMode,
} from "../types";

export const STORE_NAME = "the-ranking-store";
export const DATA_VERSION = 4;

export interface PersistedAppState {
  collections: Collection[];
  items: MediaItem[];
  matches: EloMatch[];
  eloKFactor: number;
  language: Language;
  gameApiProvider: GameApiProvider;
  theme: ThemeMode;
  autoCheckUpdates: boolean;
}

export interface ExportedAppData extends PersistedAppState {
  version: number;
  exportedAt: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function detectDefaultLanguage(): Language {
  if (typeof navigator !== "undefined" && navigator.language) {
    return navigator.language.toLowerCase().startsWith("es") ? "es" : "en";
  }
  return "en";
}

export function normalizePersistedState(value: unknown): PersistedAppState {
  if (!isObject(value)) throw new Error("El archivo no contiene un objeto válido");
  if (!Array.isArray(value.collections) || !Array.isArray(value.items)) {
    throw new Error("Faltan las colecciones o los items");
  }

  const collections = value.collections.filter(
    (entry): entry is Collection =>
      isObject(entry) &&
      typeof entry.id === "string" &&
      typeof entry.name === "string" &&
      typeof entry.mediaType === "string",
  );
  const collectionIds = new Set(collections.map((collection) => collection.id));
  const legacyMatches: EloMatch[] = [];
  const items = value.items
    .filter(
      (entry): entry is MediaItem =>
        isObject(entry) &&
        typeof entry.id === "string" &&
        typeof entry.title === "string" &&
        typeof entry.collectionId === "string" &&
        collectionIds.has(entry.collectionId),
    )
    .map((item) => {
      const legacyHistory = (item as MediaItem & { matchHistory?: EloMatch[] })
        .matchHistory;
      if (Array.isArray(legacyHistory)) legacyMatches.push(...legacyHistory);
      const normalized = { ...item } as MediaItem & { matchHistory?: EloMatch[] };
      delete normalized.matchHistory;
      return {
        ...normalized,
        localImage:
          typeof item.localImage === "string" && item.localImage.trim()
            ? item.localImage.trim()
            : undefined,
        draws: Number.isFinite(item.draws) ? item.draws : 0,
        metadata: isObject(item.metadata) ? item.metadata : {},
      };
    });

  const rawMatches = Array.isArray(value.matches) ? value.matches : legacyMatches;
  const matchesById = new Map<string, EloMatch>();
  for (const entry of rawMatches) {
    if (isObject(entry) && typeof entry.id === "string") {
      matchesById.set(entry.id, entry as unknown as EloMatch);
    }
  }
  const matches = [...matchesById.values()].sort((a, b) => b.timestamp - a.timestamp);

  const eloKFactor =
    typeof value.eloKFactor === "number" && Number.isFinite(value.eloKFactor)
      ? Math.min(128, Math.max(8, Math.round(value.eloKFactor)))
      : 32;

  const language: Language =
    value.language === "es" || value.language === "en"
      ? value.language
      : detectDefaultLanguage();

  const gameApiProvider: GameApiProvider =
    value.gameApiProvider === "rawg" || value.gameApiProvider === "igdb"
      ? value.gameApiProvider
      : "igdb";

  const theme: ThemeMode =
    value.theme === "oled" || value.theme === "light" || value.theme === "cockpit"
      ? value.theme
      : "cockpit";

  const autoCheckUpdates =
    typeof value.autoCheckUpdates === "boolean" ? value.autoCheckUpdates : true;

  return {
    collections,
    items,
    matches,
    eloKFactor,
    language,
    gameApiProvider,
    theme,
    autoCheckUpdates,
  };
}

export function migratePersistedState(value: unknown): PersistedAppState {
  return normalizePersistedState(value);
}

function getBrowserStorage(): Storage | null {
  try {
    if (
      typeof localStorage !== "undefined" &&
      typeof localStorage.getItem === "function" &&
      typeof localStorage.setItem === "function"
    ) {
      return localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export const appStateStorage: StateStorage = {
  async getItem(name) {
    const browserStorage = getBrowserStorage();
    if (!isTauri()) return browserStorage?.getItem(name) ?? null;
    const nativeValue = await invoke<string | null>("load_app_state");
    return nativeValue ?? browserStorage?.getItem(name) ?? null;
  },
  async setItem(name, value) {
    if (!isTauri()) {
      getBrowserStorage()?.setItem(name, value);
      return;
    }
    await invoke("save_app_state", { contents: value });
  },
  async removeItem(name) {
    if (!isTauri()) {
      getBrowserStorage()?.removeItem(name);
      return;
    }
    await invoke("remove_app_state");
    getBrowserStorage()?.removeItem(name);
  },
};
