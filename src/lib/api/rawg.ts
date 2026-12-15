import { invoke } from "@tauri-apps/api/core";

export interface RawgResult {
  id: number;
  name: string;
  background_image: string | null;
  released: string | null;
  rating: number;
  genres: { id: number; name: string }[];
  platforms: { platform: { id: number; name: string } }[] | null;
  developers?: { id: number; name: string }[];
}

export async function searchRawg(
  query: string,
  page = 1,
): Promise<RawgResult[]> {
  if (!query.trim()) return [];
  const results = await invoke<RawgResult[]>("rawg_search", { query, page });
  return Array.isArray(results) ? results : [];
}

export function rawgResultToMetadata(result: RawgResult) {
  return {
    year: result.released ? new Date(result.released).getFullYear() : undefined,
    genre: result.genres.map((genre) => genre.name).join(", "),
    platform: result.platforms
      ?.slice(0, 3)
      .map((platform) => platform.platform.name)
      .join(", "),
    developer: result.developers?.map((developer) => developer.name).join(", "),
    rating: Number.isFinite(result.rating) ? result.rating.toFixed(1) : undefined,
  };
}
