import moviesPopular from '@data/movies/popular.json';
import moviesExtended from '@data/movies/extended.json';
import animePopular from '@data/anime/popular.json';
import animeExtended from '@data/anime/extended.json';
import { filterCatalog, type GameFilters } from '@/engine/filters';
import type { CatalogProvider } from '@/multiplayer/core';
import type { Difficulty, GameMode, MediaCard } from '@/types/media';

const MOVIES_POPULAR = moviesPopular as MediaCard[];
const MOVIES_ALL: MediaCard[] = [
  ...MOVIES_POPULAR,
  ...(moviesExtended as MediaCard[]),
];

const ANIME_POPULAR = animePopular as MediaCard[];
const ANIME_ALL: MediaCard[] = [
  ...ANIME_POPULAR,
  ...(animeExtended as MediaCard[]),
];

/**
 * Proveedor de catálogos estáticos empaquetados dentro del bundle del Worker.
 * Cero llamadas a APIs externas y 100 % consistente con el frontend en GH Pages.
 */
export class BundledCatalogProvider implements CatalogProvider {
  getCatalog(
    category: GameMode,
    difficulty: Difficulty,
    filters: GameFilters | null,
  ): MediaCard[] {
    const base =
      category === 'movies'
        ? difficulty === 'popular'
          ? MOVIES_POPULAR
          : MOVIES_ALL
        : difficulty === 'popular'
          ? ANIME_POPULAR
          : ANIME_ALL;

    if (!filters) return [...base];
    return filterCatalog(base, category, filters);
  }
}
