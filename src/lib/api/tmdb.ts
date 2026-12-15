import { invoke } from "@tauri-apps/api/core";
import type { Language } from "../../types";

const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/w500";

export interface TmdbResult {
  id: number;
  title?: string;
  name?: string;
  poster_path: string | null;
  release_date?: string;
  first_air_date?: string;
  overview: string;
  vote_average: number;
  genre_ids: number[];
}

export async function searchTmdb(
  query: string,
  type: "movie" | "tv",
  language: Language = "en",
  page = 1,
): Promise<TmdbResult[]> {
  if (!query.trim()) return [];
  const results = await invoke<TmdbResult[]>("tmdb_search", {
    query,
    mediaType: type,
    language: language === "es" ? "es-ES" : "en-US",
    page,
  });
  return Array.isArray(results) ? results : [];
}

export function getTmdbImageUrl(path: string | null): string {
  return path ? `${TMDB_IMAGE_BASE}${path}` : "";
}

export function tmdbResultToMetadata(result: TmdbResult) {
  const date = result.release_date ?? result.first_air_date;
  return {
    year: date ? new Date(date).getFullYear() || undefined : undefined,
    description: result.overview,
    rating: Number.isFinite(result.vote_average)
      ? result.vote_average.toFixed(1)
      : undefined,
  };
}
