import { invoke } from "@tauri-apps/api/core";

export interface ItunesAlbum {
  collectionId: number;
  collectionName: string;
  artistName: string;
  artworkUrl100?: string;
  releaseDate?: string;
  primaryGenreName?: string;
}

export async function searchItunes(query: string): Promise<ItunesAlbum[]> {
  if (!query.trim()) return [];
  const results = await invoke<ItunesAlbum[]>("itunes_search", { query });
  return Array.isArray(results) ? results : [];
}

export function getItunesCoverUrl(artworkUrl100?: string): string {
  if (!artworkUrl100) return "";
  return artworkUrl100.replace(/100x100bb/i, "600x600bb");
}

export function itunesResultToMetadata(album: ItunesAlbum) {
  const year = album.releaseDate
    ? new Date(album.releaseDate).getFullYear() || undefined
    : undefined;
  return {
    year,
    artist: album.artistName || undefined,
    genre: album.primaryGenreName || undefined,
  };
}
