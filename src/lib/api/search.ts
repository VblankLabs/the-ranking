import type {
  GameApiProvider,
  Language,
  MediaItem,
  MediaType,
} from "../../types";
import { MEDIA_TYPE_CONFIG } from "../../types";
import { getTmdbImageUrl, searchTmdb, tmdbResultToMetadata } from "./tmdb";
import { getIgdbCoverUrl, igdbResultToMetadata, searchIgdb } from "./igdb";
import { rawgResultToMetadata, searchRawg } from "./rawg";
import { getJikanCoverUrl, jikanResultToMetadata, searchJikan } from "./jikan";
import {
  getOpenLibraryCoverUrl,
  openLibraryResultToMetadata,
  searchOpenLibrary,
} from "./openlibrary";
import {
  getItunesCoverUrl,
  itunesMovieResultToMetadata,
  itunesResultToMetadata,
  searchItunes,
  searchItunesMovies,
} from "./itunes";
import {
  getTvMazeCoverUrl,
  searchTvMaze,
  tvMazeResultToMetadata,
} from "./tvmaze";

export interface UnifiedSearchResult {
  externalId: string;
  title: string;
  imageUrl: string;
  year?: number;
  subtitle?: string;
  metadata: MediaItem["metadata"];
}

export async function searchMediaDatabase(
  mediaType: MediaType,
  query: string,
  options: {
    language: Language;
    gameProvider: GameApiProvider;
    strictFranchise?: boolean;
  },
): Promise<UnifiedSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const config = MEDIA_TYPE_CONFIG[mediaType];

  if (config.searchApi === "tmdb") {
    const tmdbType = config.tmdbType ?? "movie";
    try {
      const results = await searchTmdb(trimmed, tmdbType, options.language);
      return results.map((item) => {
        const metadata = tmdbResultToMetadata(item);
        return {
          externalId: `tmdb:${item.id}`,
          title: item.title ?? item.name ?? "Untitled",
          imageUrl: getTmdbImageUrl(item.poster_path),
          year: metadata.year,
          subtitle: metadata.rating ? `TMDB ${metadata.rating}` : undefined,
          metadata,
        };
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const isMissingKey =
        msg.toLowerCase().includes("ajustes") ||
        msg.toLowerCase().includes("not configured");
      if (!isMissingKey) throw err;

      // Zero-key automatic fallback: iTunes Movies for films, TVMaze for TV shows
      if (tmdbType === "tv") {
        const shows = await searchTvMaze(trimmed);
        return shows.map((entry) => {
          const metadata = tvMazeResultToMetadata(entry);
          return {
            externalId: `tvmaze:${entry.show.id}`,
            title: entry.show.name,
            imageUrl: getTvMazeCoverUrl(entry),
            year: metadata.year,
            subtitle: metadata.rating ? `TVMaze ${metadata.rating}` : metadata.genre,
            metadata,
          };
        });
      }

      const movies = await searchItunesMovies(trimmed, options.language);
      return movies.map((movie) => {
        const metadata = itunesMovieResultToMetadata(movie);
        return {
          externalId: `itunes-movie:${movie.trackId}`,
          title: movie.trackName,
          imageUrl: getItunesCoverUrl(movie.artworkUrl100),
          year: metadata.year,
          subtitle: metadata.director || metadata.genre,
          metadata,
        };
      });
    }
  }

  if (config.searchApi === "game") {
    if (options.gameProvider === "rawg") {
      const results = await searchRawg(trimmed);
      return results.map((item) => {
        const metadata = rawgResultToMetadata(item);
        return {
          externalId: `rawg:${item.id}`,
          title: item.name,
          imageUrl: item.background_image ?? "",
          year: metadata.year,
          subtitle: metadata.platform,
          metadata,
        };
      });
    }

    const results = await searchIgdb(trimmed, options.strictFranchise ?? false);
    return results.map((item) => {
      const metadata = igdbResultToMetadata(item);
      return {
        externalId: `igdb:${item.id}`,
        title: item.name,
        imageUrl: item.cover?.image_id ? getIgdbCoverUrl(item.cover.image_id) : "",
        year: metadata.year,
        subtitle: metadata.platform,
        metadata,
      };
    });
  }

  if (config.searchApi === "jikan") {
    const results = await searchJikan(trimmed);
    return results.map((item) => {
      const metadata = jikanResultToMetadata(item);
      return {
        externalId: `mal:${item.mal_id}`,
        title: item.title_english || item.title,
        imageUrl: getJikanCoverUrl(item),
        year: metadata.year,
        subtitle: metadata.studio || metadata.genre,
        metadata,
      };
    });
  }

  if (config.searchApi === "openlibrary") {
    const results = await searchOpenLibrary(trimmed);
    return results.map((item) => {
      const metadata = openLibraryResultToMetadata(item);
      return {
        externalId: `ol:${item.key}`,
        title: item.title,
        imageUrl: getOpenLibraryCoverUrl(item.cover_i),
        year: metadata.year,
        subtitle: metadata.author,
        metadata,
      };
    });
  }

  if (config.searchApi === "itunes") {
    const results = await searchItunes(trimmed);
    return results.map((item) => {
      const metadata = itunesResultToMetadata(item);
      return {
        externalId: `itunes:${item.collectionId}`,
        title: item.collectionName,
        imageUrl: getItunesCoverUrl(item.artworkUrl100),
        year: metadata.year,
        subtitle: metadata.artist,
        metadata,
      };
    });
  }

  return [];
}
