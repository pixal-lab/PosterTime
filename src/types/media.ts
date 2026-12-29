export type GameMode = 'movies' | 'anime';

export type Difficulty = 'popular' | 'all';

export interface MediaCard {
  id: string;
  title: string;
  originalTitle: string;
  year: number;
  posterUrl: string;
  genres: string[];
  /** Demografías de anime normalizadas (ej. `Shonen`, `Seinen`, `Shoujo`, `Josei`). */
  demographics?: string[];
  externalUrl: string;
}

export interface CatalogManifest {
  version: string;
  generatedAt: string;
  counts: {
    movies: {
      popular: number;
      extended: number;
    };
    anime: {
      popular: number;
      extended: number;
    };
  };
}
