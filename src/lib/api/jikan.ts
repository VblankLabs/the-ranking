import { invoke } from "@tauri-apps/api/core";

export interface JikanAnime {
  mal_id: number;
  title: string;
  title_english?: string | null;
  images?: {
    jpg?: { image_url?: string; large_image_url?: string };
    webp?: { image_url?: string; large_image_url?: string };
  };
  year?: number | null;
  aired?: { prop?: { from?: { year?: number | null } } };
  score?: number | null;
  synopsis?: string | null;
  genres?: Array<{ name: string }>;
  studios?: Array<{ name: string }>;
}

export async function searchJikan(
  query: string,
  page = 1,
): Promise<JikanAnime[]> {
  if (!query.trim()) return [];
  const results = await invoke<JikanAnime[]>("jikan_search", { query, page });
  return Array.isArray(results) ? results : [];
}

export function getJikanCoverUrl(anime: JikanAnime): string {
  return (
    anime.images?.jpg?.large_image_url ??
    anime.images?.jpg?.image_url ??
    anime.images?.webp?.large_image_url ??
    ""
  );
}

export function jikanResultToMetadata(anime: JikanAnime) {
  const year = anime.year ?? anime.aired?.prop?.from?.year ?? undefined;
  return {
    year: typeof year === "number" ? year : undefined,
    genre: anime.genres?.map((g) => g.name).join(", ") || undefined,
    studio: anime.studios?.map((s) => s.name).join(", ") || undefined,
    rating: typeof anime.score === "number" ? anime.score.toFixed(1) : undefined,
    description: anime.synopsis ?? undefined,
  };
}
