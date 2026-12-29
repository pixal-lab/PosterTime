import type { GameMode, MediaCard } from '@/types/media';

export type DecadeKey =
  | 'pre2000'
  | '1970s'
  | '1980s'
  | '1990s'
  | '2000s'
  | '2010s'
  | '2020s';

export interface DecadeOption {
  key: DecadeKey;
  label: string;
  minYear: number;
  maxYear: number;
}

export const DECADE_OPTIONS: Record<GameMode, readonly DecadeOption[]> = {
  movies: [
    { key: '1970s', label: '70s', minYear: 1970, maxYear: 1979 },
    { key: '1980s', label: '80s', minYear: 1980, maxYear: 1989 },
    { key: '1990s', label: '90s', minYear: 1990, maxYear: 1999 },
    { key: '2000s', label: '2000s', minYear: 2000, maxYear: 2009 },
    { key: '2010s', label: '2010s', minYear: 2010, maxYear: 2019 },
    { key: '2020s', label: '2020s', minYear: 2020, maxYear: 2099 },
  ],
  anime: [
    { key: 'pre2000', label: 'Pre-2000', minYear: 1960, maxYear: 1999 },
    { key: '2000s', label: '2000s', minYear: 2000, maxYear: 2009 },
    { key: '2010s', label: '2010s', minYear: 2010, maxYear: 2019 },
    { key: '2020s', label: '2020s', minYear: 2020, maxYear: 2099 },
  ],
};

export const GENRE_OPTIONS: Record<GameMode, readonly string[]> = {
  movies: [
    'Acción',
    'Animación',
    'Aventura',
    'Ciencia ficción',
    'Comedia',
    'Crimen',
    'Drama',
    'Familia',
    'Fantasía',
    'Misterio',
    'Romance',
    'Suspense',
    'Terror',
  ],
  anime: [
    'Acción',
    'Aventura',
    'Ciencia ficción',
    'Comedia',
    'Deportes',
    'Drama',
    'Fantasía',
    'Mecha',
    'Misterio',
    'Psicológico',
    'Recuentos de la vida',
    'Romance',
    'Sobrenatural',
    'Terror',
  ],
};

export const DEMOGRAPHIC_OPTIONS: readonly string[] = [
  'Shonen',
  'Seinen',
  'Shoujo',
  'Josei',
  'Kodomo',
];

export const TARGET_SCORE_OPTIONS = [5, 10, 15, 20] as const;
export const LIVES_OPTIONS = [1, 3, 5] as const;

export interface GameFilters {
  decades: DecadeKey[];
  genres: string[];
  demographics: string[];
}

export const EMPTY_GAME_FILTERS: GameFilters = {
  decades: [],
  genres: [],
  demographics: [],
};

export interface MatchSettings {
  filters: GameFilters;
  targetScore: number;
  initialLives: number;
}

export const DEFAULT_MATCH_SETTINGS: MatchSettings = {
  filters: EMPTY_GAME_FILTERS,
  targetScore: 10,
  initialLives: 3,
};

/**
 * Filtra un catálogo según las décadas, géneros y demografías seleccionados.
 * Entre categorías se aplica AND (debe cumplir cada grupo activo), y dentro de
 * cada grupo se aplica OR (basta con coincidir con una opción marcada).
 */
export function filterCatalog(
  cards: readonly MediaCard[],
  mode: GameMode,
  filters: GameFilters,
): MediaCard[] {
  const activeDecades = DECADE_OPTIONS[mode].filter((d) =>
    filters.decades.includes(d.key),
  );
  const activeGenres =
    filters.genres.length > 0 ? new Set(filters.genres) : null;
  const activeDemographics =
    mode === 'anime' && filters.demographics.length > 0
      ? new Set(filters.demographics)
      : null;

  if (
    activeDecades.length === 0 &&
    !activeGenres &&
    !activeDemographics
  ) {
    return [...cards];
  }

  return cards.filter((card) => {
    if (
      activeDecades.length > 0 &&
      !activeDecades.some(
        (d) => card.year >= d.minYear && card.year <= d.maxYear,
      )
    ) {
      return false;
    }

    if (
      activeGenres &&
      !card.genres.some((genre) => activeGenres.has(genre))
    ) {
      return false;
    }

    if (activeDemographics) {
      const cardDemo = card.demographics ?? [];
      if (!cardDemo.some((demo) => activeDemographics.has(demo))) {
        return false;
      }
    }

    return true;
  });
}

export function hasActiveFilters(filters: GameFilters): boolean {
  return (
    filters.decades.length > 0 ||
    filters.genres.length > 0 ||
    filters.demographics.length > 0
  );
}

/** Cuenta cuántas opciones/reglas difieren de la partida clásica. */
export function countCustomSettings(
  mode: GameMode,
  settings: MatchSettings,
): number {
  let count =
    settings.filters.decades.length + settings.filters.genres.length;
  if (mode === 'anime') {
    count += settings.filters.demographics.length;
  }
  if (settings.targetScore !== DEFAULT_MATCH_SETTINGS.targetScore) count += 1;
  if (settings.initialLives !== DEFAULT_MATCH_SETTINGS.initialLives) count += 1;
  return count;
}

/** Resumen compacto para mostrar en chips, compartir resultados o reportes de bug. */
export function formatFilterSummary(
  mode: GameMode,
  filters: GameFilters,
): string {
  const parts: string[] = [];
  if (filters.decades.length > 0) {
    const labels = DECADE_OPTIONS[mode]
      .filter((d) => filters.decades.includes(d.key))
      .map((d) => d.label);
    if (labels.length > 0) parts.push(labels.join(', '));
  }
  if (mode === 'anime' && filters.demographics.length > 0) {
    parts.push(filters.demographics.join(', '));
  }
  if (filters.genres.length > 0) {
    parts.push(filters.genres.join(', '));
  }
  return parts.join(' · ');
}

/** Limpia filtros que no aplican al cambiar entre Películas y Anime. */
export function sanitizeFiltersForMode(
  mode: GameMode,
  filters: GameFilters,
): GameFilters {
  const validDecades = new Set(DECADE_OPTIONS[mode].map((d) => d.key));
  const validGenres = new Set(GENRE_OPTIONS[mode]);
  return {
    decades: filters.decades.filter((d) => validDecades.has(d)),
    genres: filters.genres.filter((g) => validGenres.has(g)),
    demographics: mode === 'anime' ? filters.demographics : [],
  };
}
