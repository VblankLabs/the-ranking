import { invoke } from "@tauri-apps/api/core";

export interface TvMazeShowEntry {
  score: number;
  show: {
    id: number;
    name: string;
    premiered?: string | null;
    genres?: string[];
    rating?: { average?: number | null };
    image?: { medium?: string; original?: string } | null;
    summary?: string | null;
  };
}

export async function searchTvMaze(query: string): Promise<TvMazeShowEntry[]> {
  if (!query.trim()) return [];
  const results = await invoke<TvMazeShowEntry[]>("tvmaze_search", { query });
  return Array.isArray(results) ? results : [];
}

export function getTvMazeCoverUrl(entry: TvMazeShowEntry): string {
  const raw = entry.show.image?.original || entry.show.image?.medium || "";
  return raw.replace(/^http:\/\//i, "https://");
}

function stripHtml(html?: string | null): string | undefined {
  if (!html) return undefined;
  const cleaned = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || undefined;
}

export function tvMazeResultToMetadata(entry: TvMazeShowEntry) {
  const year = entry.show.premiered
    ? new Date(entry.show.premiered).getFullYear() || undefined
    : undefined;
  const avg = entry.show.rating?.average;
  return {
    year,
    genre: entry.show.genres?.slice(0, 2).join(", ") || undefined,
    rating: typeof avg === "number" && Number.isFinite(avg) ? avg.toFixed(1) : undefined,
    description: stripHtml(entry.show.summary),
  };
}
