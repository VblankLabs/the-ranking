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

export interface SearchPageResult {
  items: UnifiedSearchResult[];
  hasMore: boolean;
}

export interface SearchOptions {
  language: Language;
  gameProvider: GameApiProvider;
  strictFranchise?: boolean;
  page?: number;
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function matchesPartialQuery(title: string, query: string): boolean {
  const tokens = normalizeForMatch(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return true;
  const hay = normalizeForMatch(title);
  const compactHay = hay.replace(/\s+/g, "");
  return tokens.every(
    (token) => hay.includes(token) || compactHay.includes(token),
  );
}

export function getPrefixFallbackQuery(query: string): string | null {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return null;
  return words.slice(0, -1).join(" ");
}

async function fetchRawPage(
  mediaType: MediaType,
  query: string,
  options: SearchOptions,
  page: number,
): Promise<SearchPageResult> {
  const config = MEDIA_TYPE_CONFIG[mediaType];

  if (config.searchApi === "tmdb") {
    const tmdbType = config.tmdbType ?? "movie";
    try {
      const results = await searchTmdb(trimmedOr(query), tmdbType, options.language, page);
      return {
        items: results.map((item) => {
          const metadata = tmdbResultToMetadata(item);
          return {
            externalId: `tmdb:${item.id}`,
            title: item.title ?? item.name ?? "Untitled",
            imageUrl: getTmdbImageUrl(item.poster_path),
            year: metadata.year,
            subtitle: metadata.rating ? `TMDB ${metadata.rating}` : undefined,
            metadata,
          };
        }),
        hasMore: results.length >= 20,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const isMissingKey =
        msg.toLowerCase().includes("ajustes") ||
        msg.toLowerCase().includes("not configured");
      if (!isMissingKey) throw err;

      // Zero-key automatic fallback: iTunes Movies for films, TVMaze for TV shows
      if (tmdbType === "tv") {
        if (page > 1) return { items: [], hasMore: false };
        const shows = await searchTvMaze(trimmedOr(query));
        return {
          items: shows.map((entry) => {
            const metadata = tvMazeResultToMetadata(entry);
            return {
              externalId: `tvmaze:${entry.show.id}`,
              title: entry.show.name,
              imageUrl: getTvMazeCoverUrl(entry),
              year: metadata.year,
              subtitle: metadata.rating
                ? `TVMaze ${metadata.rating}`
                : metadata.genre,
              metadata,
            };
          }),
          hasMore: false,
        };
      }

      const movies = await searchItunesMovies(
        trimmedOr(query),
        options.language,
        page,
      );
      return {
        items: movies.map((movie) => {
          const metadata = itunesMovieResultToMetadata(movie);
          return {
            externalId: `itunes-movie:${movie.trackId}`,
            title: movie.trackName,
            imageUrl: getItunesCoverUrl(movie.artworkUrl100),
            year: metadata.year,
            subtitle: metadata.director || metadata.genre,
            metadata,
          };
        }),
        hasMore: movies.length >= 25,
      };
    }
  }

  if (config.searchApi === "game") {
    if (options.gameProvider === "rawg") {
      const results = await searchRawg(trimmedOr(query), page);
      return {
        items: results.map((item) => {
          const metadata = rawgResultToMetadata(item);
          return {
            externalId: `rawg:${item.id}`,
            title: item.name,
            imageUrl: item.background_image ?? "",
            year: metadata.year,
            subtitle: metadata.platform,
            metadata,
          };
        }),
        hasMore: results.length >= 25,
      };
    }

    const results = await searchIgdb(
      trimmedOr(query),
      options.strictFranchise ?? false,
      page,
    );
    return {
      items: results.map((item) => {
        const metadata = igdbResultToMetadata(item);
        return {
          externalId: `igdb:${item.id}`,
          title: item.name,
          imageUrl: item.cover?.image_id
            ? getIgdbCoverUrl(item.cover.image_id)
            : "",
          year: metadata.year,
          subtitle: metadata.platform,
          metadata,
        };
      }),
      // Rust already applies category/cover/strictFranchise filters directly in IGDB `where`,
      // so a full 25-item batch accurately signals more pages are available.
      hasMore: results.length >= 25,
    };
  }

  if (config.searchApi === "jikan") {
    const results = await searchJikan(trimmedOr(query), page);
    return {
      items: results.map((item) => {
        const metadata = jikanResultToMetadata(item);
        return {
          externalId: `mal:${item.mal_id}`,
          title: item.title_english || item.title,
          imageUrl: getJikanCoverUrl(item),
          year: metadata.year,
          subtitle: metadata.studio || metadata.genre,
          metadata,
        };
      }),
      hasMore: results.length >= 25,
    };
  }

  if (config.searchApi === "openlibrary") {
    const results = await searchOpenLibrary(trimmedOr(query), page);
    return {
      items: results.map((item) => {
        const metadata = openLibraryResultToMetadata(item);
        return {
          externalId: `ol:${item.key}`,
          title: item.title,
          imageUrl: getOpenLibraryCoverUrl(item.cover_i),
          year: metadata.year,
          subtitle: metadata.author,
          metadata,
        };
      }),
      hasMore: results.length >= 25,
    };
  }

  if (config.searchApi === "itunes") {
    const results = await searchItunes(trimmedOr(query), page);
    return {
      items: results.map((item) => {
        const metadata = itunesResultToMetadata(item);
        return {
          externalId: `itunes:${item.collectionId}`,
          title: item.collectionName,
          imageUrl: getItunesCoverUrl(item.artworkUrl100),
          year: metadata.year,
          subtitle: metadata.artist,
          metadata,
        };
      }),
      hasMore: results.length >= 25,
    };
  }

  return { items: [], hasMore: false };
}

function trimmedOr(query: string): string {
  return query.trim();
}

export async function searchMediaDatabasePage(
  mediaType: MediaType,
  query: string,
  options: SearchOptions,
): Promise<SearchPageResult> {
  const trimmed = query.trim();
  if (!trimmed) return { items: [], hasMore: false };
  const page = Math.max(1, options.page ?? 1);

  const primary = await fetchRawPage(mediaType, trimmed, options, page);

  // If the user typed a partial trailing word (e.g. "dragon ball figh") and an API
  // requires full words and returned 0 hits on page 1, search the preceding words
  // and filter client-side for partial prefix matches.
  if (page === 1 && primary.items.length === 0) {
    const broader = getPrefixFallbackQuery(trimmed);
    if (broader) {
      const fallbackPage = await fetchRawPage(mediaType, broader, options, 1);
      const matched = fallbackPage.items.filter((item) =>
        matchesPartialQuery(item.title, trimmed),
      );
      if (matched.length > 0) {
        return { items: matched, hasMore: false };
      }
    }
  }

  return primary;
}

export async function searchMediaDatabase(
  mediaType: MediaType,
  query: string,
  options: SearchOptions,
): Promise<UnifiedSearchResult[]> {
  const { items } = await searchMediaDatabasePage(mediaType, query, options);
  return items;
}
