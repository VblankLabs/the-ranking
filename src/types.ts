export type MediaType =
  | "movie"
  | "game"
  | "tv"
  | "anime"
  | "music"
  | "book"
  | "custom";

export type Language = "es" | "en";
export type GameApiProvider = "igdb" | "rawg";
export type ThemeMode = "cockpit" | "oled" | "light";

export interface EloMatch {
  id: string;
  result?: "win" | "draw";
  itemAId?: string;
  itemBId?: string;
  itemATitle?: string;
  itemBTitle?: string;
  winnerId: string;
  loserId: string;
  winnerTitle: string;
  loserTitle: string;
  winnerEloBefore: number;
  loserEloBefore: number;
  winnerEloAfter: number;
  loserEloAfter: number;
  effectiveK?: number;
  timestamp: number;
}

export interface MediaItem {
  id: string;
  title: string;
  imageUrl: string;
  localImage?: string;
  mediaType: MediaType;
  collectionId: string;
  elo: number;
  wins: number;
  losses: number;
  draws: number;
  metadata: {
    year?: number;
    genre?: string;
    director?: string;
    developer?: string;
    platform?: string;
    author?: string;
    artist?: string;
    studio?: string;
    rating?: string;
    description?: string;
    [key: string]: string | number | undefined;
  };
  externalId?: string;
  createdAt: number;
}

export interface Collection {
  id: string;
  name: string;
  mediaType: MediaType;
  description: string;
  createdAt: number;
}

export type MediaSearchApi =
  | "tmdb"
  | "game"
  | "jikan"
  | "openlibrary"
  | "itunes"
  | "none";

export const MEDIA_TYPE_CONFIG: Record<
  MediaType,
  {
    label: string;
    labelKey:
      | "media.movie"
      | "media.game"
      | "media.tv"
      | "media.anime"
      | "media.music"
      | "media.book"
      | "media.custom";
    color: string;
    searchApi: MediaSearchApi;
    requiresApiKey: boolean;
    tmdbType?: "movie" | "tv";
  }
> = {
  movie: {
    label: "Películas",
    labelKey: "media.movie",
    color: "#e8a045",
    searchApi: "tmdb",
    requiresApiKey: false,
    tmdbType: "movie",
  },
  game: {
    label: "Videojuegos",
    labelKey: "media.game",
    color: "#4a9eff",
    searchApi: "game",
    requiresApiKey: true,
  },
  tv: {
    label: "Series",
    labelKey: "media.tv",
    color: "#22c55e",
    searchApi: "tmdb",
    requiresApiKey: false,
    tmdbType: "tv",
  },
  anime: {
    label: "Anime",
    labelKey: "media.anime",
    color: "#e879f9",
    searchApi: "jikan",
    requiresApiKey: false,
  },
  music: {
    label: "Música",
    labelKey: "media.music",
    color: "#f43f5e",
    searchApi: "itunes",
    requiresApiKey: false,
  },
  book: {
    label: "Libros",
    labelKey: "media.book",
    color: "#a78bfa",
    searchApi: "openlibrary",
    requiresApiKey: false,
  },
  custom: {
    label: "Personalizado",
    labelKey: "media.custom",
    color: "#94a3b8",
    searchApi: "none",
    requiresApiKey: false,
  },
};
