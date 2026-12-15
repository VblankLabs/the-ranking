import { invoke } from "@tauri-apps/api/core";
import type { Language } from "../../types";

export interface ItunesAlbum {
  collectionId: number;
  collectionName: string;
  artistName: string;
  artworkUrl100?: string;
  releaseDate?: string;
  primaryGenreName?: string;
}

export interface ItunesMovie {
  trackId: number;
  trackName: string;
  artistName?: string;
  artworkUrl100?: string;
  releaseDate?: string;
  primaryGenreName?: string;
  longDescription?: string;
}

export async function searchItunes(
  query: string,
  page = 1,
): Promise<ItunesAlbum[]> {
  if (!query.trim()) return [];
  const results = await invoke<ItunesAlbum[]>("itunes_search", { query, page });
  return Array.isArray(results) ? results : [];
}

export async function searchItunesMovies(
  query: string,
  language: Language = "en",
  page = 1,
): Promise<ItunesMovie[]> {
  if (!query.trim()) return [];
  const results = await invoke<ItunesMovie[]>("itunes_movie_search", {
    query,
    language: language === "es" ? "es-ES" : "en-US",
    page,
  });
  return Array.isArray(results) ? results : [];
}

export function getItunesCoverUrl(artworkUrl100?: string): string {
  if (!artworkUrl100) return "";
  return artworkUrl100.replace(/\d+x\d+bb/i, "600x600bb");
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

export function itunesMovieResultToMetadata(movie: ItunesMovie) {
  const year = movie.releaseDate
    ? new Date(movie.releaseDate).getFullYear() || undefined
    : undefined;
  return {
    year,
    director: movie.artistName || undefined,
    genre: movie.primaryGenreName || undefined,
    description: movie.longDescription || undefined,
  };
}
