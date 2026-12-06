import { invoke } from "@tauri-apps/api/core";

export interface IgdbGame {
  id: number;
  name: string;
  cover?: { image_id: string };
  first_release_date?: number;
  genres?: { name: string }[];
  rating?: number;
  aggregated_rating?: number;
  aggregated_rating_count?: number;
  platforms?: { name: string }[];
  summary?: string;
  category?: number;
  version_parent?: number;
  collection?: number;
  franchises?: number[];
}

export async function searchIgdb(
  query: string,
  strictFranchise = false,
): Promise<IgdbGame[]> {
  if (!query.trim()) return [];
  const raw = await invoke<IgdbGame[]>("igdb_search", { query });
  const data = Array.isArray(raw) ? raw : [];
  const allowedCategories = new Set([0, 4, 8, 9, 10, 11]);

  return data.filter((game) => {
    if (game.category !== undefined && !allowedCategories.has(game.category)) {
      return false;
    }
    if (game.version_parent || !game.cover?.image_id) return false;
    const hasFranchise =
      game.collection !== undefined || Boolean(game.franchises?.length);
    if (strictFranchise) return hasFranchise;
    return (game.aggregated_rating_count ?? 0) > 0 || Boolean(game.rating);
  });
}

export function getIgdbCoverUrl(imageId: string): string {
  return `https://images.igdb.com/igdb/image/upload/t_cover_big/${imageId}.jpg`;
}

export function igdbResultToMetadata(game: IgdbGame) {
  return {
    year: game.first_release_date
      ? new Date(game.first_release_date * 1000).getFullYear()
      : undefined,
    genre: game.genres?.map((genre) => genre.name).join(", "),
    platform: game.platforms
      ?.slice(0, 3)
      .map((platform) => platform.name)
      .join(", "),
    rating: game.rating ? (game.rating / 10).toFixed(1) : undefined,
    description: game.summary,
  };
}
