import type { CatalogManifest, MediaCard } from '../../src/types/media';

export interface RawTmdbMovie {
  id: number;
  title: string;
  original_title?: string;
  release_date?: string | null;
  poster_path?: string | null;
  clean_poster_path?: string | null;
  genre_ids?: number[];
  vote_count: number;
  popularity?: number;
}

export interface RawAnilistRelationEdge {
  relationType?: string | null;
  node?: {
    id?: number | null;
    type?: string | null;
    format?: string | null;
  } | null;
}

export interface RawAnilistMedia {
  id: number;
  title?: {
    romaji?: string | null;
    english?: string | null;
    native?: string | null;
  } | null;
  startDate?: {
    year?: number | null;
  } | null;
  coverImage?: {
    extraLarge?: string | null;
    large?: string | null;
  } | null;
  genres?: string[] | null;
  tags?: Array<{ name?: string | null } | null> | null;
  popularity?: number | null;
  relations?: {
    edges?: Array<RawAnilistRelationEdge | null> | null;
  } | null;
}

export interface BlacklistConfig {
  movies: string[];
  anime: string[];
}

export interface OverridesConfig {
  movies: Record<string, Partial<MediaCard>>;
  anime: Record<string, Partial<MediaCard>>;
}

export type ScoredMediaCard = MediaCard & { score: number };

export const ANILIST_DEMOGRAPHIC_MAP: Record<string, string> = {
  Shounen: 'Shonen',
  Seinen: 'Seinen',
  Shoujo: 'Shoujo',
  Josei: 'Josei',
  Kids: 'Kodomo',
};

export function extractAnimeDemographics(
  tags?: Array<{ name?: string | null } | null> | null,
): string[] {
  if (!Array.isArray(tags)) return [];
  const found = new Set<string>();
  for (const tag of tags) {
    const rawName = tag?.name?.trim();
    if (!rawName) continue;
    const mapped = ANILIST_DEMOGRAPHIC_MAP[rawName];
    if (mapped) {
      found.add(mapped);
    }
  }
  return Array.from(found);
}

export const ANILIST_GENRE_MAP: Record<string, string> = {
  Action: 'Acción',
  Adventure: 'Aventura',
  Comedy: 'Comedia',
  Drama: 'Drama',
  Ecchi: 'Ecchi',
  Fantasy: 'Fantasía',
  Horror: 'Terror',
  'Mahou Shoujo': 'Mahou Shoujo',
  Mecha: 'Mecha',
  Music: 'Música',
  Mystery: 'Misterio',
  Psychological: 'Psicológico',
  Romance: 'Romance',
  'Sci-Fi': 'Ciencia ficción',
  'Slice of Life': 'Recuentos de la vida',
  Sports: 'Deportes',
  Supernatural: 'Sobrenatural',
  Thriller: 'Suspense',
};

export function isValidHttpsUrl(value: string): boolean {
  if (!value || typeof value !== 'string') return false;
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.length > 0 &&
      parsed.pathname.length > 1
    );
  } catch {
    return false;
  }
}

export function extractYearFromDate(
  dateStr?: string | null,
  minYear = 1888,
  maxYear = new Date().getUTCFullYear() + 1,
): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = /^(\d{4})/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  if (!Number.isInteger(year) || year < minYear || year > maxYear) {
    return null;
  }
  return year;
}

/**
 * Determina si una entrada de AniList es secuela o continuación directa de otro anime.
 * Si posee alguna relación PREQUEL cuyo nodo sea de tipo ANIME, se descarta para
 * conservar únicamente el año de estreno original de la Temporada 1.
 */
export function isAnimeSequel(media: RawAnilistMedia): boolean {
  const edges = media.relations?.edges;
  if (!Array.isArray(edges)) return false;

  return edges.some(
    (edge) =>
      edge != null &&
      edge.relationType === 'PREQUEL' &&
      edge.node?.type === 'ANIME',
  );
}

export function normalizeTmdbMovie(
  raw: RawTmdbMovie,
  genreMap: Record<number, string>,
  options?: { minYear?: number; maxYear?: number; minVoteCount?: number },
): ScoredMediaCard | null {
  const minYear = options?.minYear ?? 1970;
  const maxYear = options?.maxYear ?? new Date().getUTCFullYear() + 1;
  const minVoteCount = options?.minVoteCount ?? 1500;

  if (!raw || typeof raw.id !== 'number' || raw.vote_count < minVoteCount) {
    return null;
  }

  const year = extractYearFromDate(raw.release_date, minYear, maxYear);
  if (year === null) return null;

  const posterPath = (raw.clean_poster_path || raw.poster_path || '').trim();
  if (!posterPath || !posterPath.startsWith('/')) return null;

  const title = (raw.title || '').trim();
  if (!title) return null;

  const originalTitle = (raw.original_title || title).trim();
  const posterUrl = `https://image.tmdb.org/t/p/w500${posterPath}`;
  if (!isValidHttpsUrl(posterUrl)) return null;

  const genres = Array.from(
    new Set(
      (raw.genre_ids ?? [])
        .map((id) => genreMap[id])
        .filter((g): g is string => Boolean(g && g.trim())),
    ),
  );

  return {
    id: `tmdb-${raw.id}`,
    title,
    originalTitle,
    year,
    posterUrl,
    genres,
    externalUrl: `https://www.themoviedb.org/movie/${raw.id}`,
    score: raw.vote_count,
  };
}

export function normalizeAnilistAnime(
  raw: RawAnilistMedia,
  options?: { minYear?: number; maxYear?: number },
): ScoredMediaCard | null {
  const minYear = options?.minYear ?? 1960;
  const maxYear = options?.maxYear ?? new Date().getUTCFullYear() + 1;

  if (!raw || typeof raw.id !== 'number') return null;
  if (isAnimeSequel(raw)) return null;

  const year = raw.startDate?.year ?? null;
  if (
    year === null ||
    !Number.isInteger(year) ||
    year < minYear ||
    year > maxYear
  ) {
    return null;
  }

  const posterUrl = (
    raw.coverImage?.extraLarge ||
    raw.coverImage?.large ||
    ''
  ).trim();
  if (!isValidHttpsUrl(posterUrl)) return null;

  const title = (
    raw.title?.english ||
    raw.title?.romaji ||
    raw.title?.native ||
    ''
  ).trim();
  if (!title) return null;

  const originalTitle = (
    raw.title?.romaji ||
    raw.title?.native ||
    title
  ).trim();

  const genres = Array.from(
    new Set(
      (raw.genres ?? [])
        .filter((g): g is string => Boolean(g && g.trim()))
        .map((g) => ANILIST_GENRE_MAP[g] ?? g.trim()),
    ),
  );

  const demographics = extractAnimeDemographics(raw.tags);

  return {
    id: `anilist-${raw.id}`,
    title,
    originalTitle,
    year,
    posterUrl,
    genres,
    ...(demographics.length > 0 ? { demographics } : {}),
    externalUrl: `https://anilist.co/anime/${raw.id}`,
    score: raw.popularity ?? 0,
  };
}

function normalizeIdWithPrefix(rawId: string, prefix: 'tmdb' | 'anilist'): string {
  const trimmed = rawId.trim();
  return trimmed.startsWith(`${prefix}-`) ? trimmed : `${prefix}-${trimmed}`;
}

function stripScore(item: ScoredMediaCard): MediaCard {
  return {
    id: item.id,
    title: item.title,
    originalTitle: item.originalTitle,
    year: item.year,
    posterUrl: item.posterUrl,
    genres: item.genres,
    ...(item.demographics && item.demographics.length > 0
      ? { demographics: item.demographics }
      : {}),
    externalUrl: item.externalUrl,
  };
}

export function isValidMediaCard(
  card: MediaCard,
  expectedPrefix?: 'tmdb' | 'anilist',
): boolean {
  if (!card || typeof card !== 'object') return false;
  if (!card.id || typeof card.id !== 'string') return false;
  if (expectedPrefix && !card.id.startsWith(`${expectedPrefix}-`)) return false;
  if (!card.title || typeof card.title !== 'string' || !card.title.trim()) {
    return false;
  }
  if (
    !card.originalTitle ||
    typeof card.originalTitle !== 'string' ||
    !card.originalTitle.trim()
  ) {
    return false;
  }
  if (
    typeof card.year !== 'number' ||
    !Number.isInteger(card.year) ||
    card.year < 1888 ||
    card.year > 2100
  ) {
    return false;
  }
  if (!isValidHttpsUrl(card.posterUrl)) return false;
  if (!isValidHttpsUrl(card.externalUrl)) return false;
  if (!Array.isArray(card.genres)) return false;
  if (card.demographics !== undefined && !Array.isArray(card.demographics)) {
    return false;
  }
  return true;
}

export interface PartitionOptions {
  prefix: 'tmdb' | 'anilist';
  blacklist?: string[];
  overrides?: Record<string, Partial<MediaCard>>;
  popularLimit: number;
  minPopularScore?: number;
  extendedLimit?: number;
}

export function curateAndPartitionCatalog(
  items: ScoredMediaCard[],
  options: PartitionOptions,
): { popular: MediaCard[]; extended: MediaCard[] } {
  const {
    prefix,
    blacklist = [],
    overrides = {},
    popularLimit,
    minPopularScore,
    extendedLimit,
  } = options;

  const blacklistSet = new Set(
    blacklist
      .filter((id) => Boolean(id && id.trim()))
      .map((id) => normalizeIdWithPrefix(id, prefix)),
  );

  const normalizedOverrides = new Map<string, Partial<MediaCard>>();
  for (const [rawKey, patch] of Object.entries(overrides)) {
    if (rawKey.trim() && patch && typeof patch === 'object') {
      normalizedOverrides.set(normalizeIdWithPrefix(rawKey, prefix), patch);
    }
  }

  // Deduplicar conservando la entrada con mayor score
  const deduped = new Map<string, ScoredMediaCard>();
  for (const item of items) {
    if (!item?.id || blacklistSet.has(item.id)) continue;
    const existing = deduped.get(item.id);
    if (!existing || item.score > existing.score) {
      deduped.set(item.id, item);
    }
  }

  const curated: ScoredMediaCard[] = [];
  for (const item of deduped.values()) {
    const patch = normalizedOverrides.get(item.id);
    const merged: ScoredMediaCard = patch
      ? {
          ...item,
          ...patch,
          id: item.id, // Nunca permitir mutar el ID canónico por accidente
          score: item.score,
        }
      : item;

    if (isValidMediaCard(merged, prefix)) {
      curated.push(merged);
    }
  }

  // Orden determinista: mayor score primero, desempate por ID
  curated.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.id.localeCompare(b.id);
  });

  const popular: MediaCard[] = [];
  const extended: MediaCard[] = [];

  for (const item of curated) {
    const meetsScore =
      minPopularScore === undefined || item.score >= minPopularScore;
    if (popular.length < popularLimit && meetsScore) {
      popular.push(stripScore(item));
    } else if (
      extendedLimit === undefined ||
      extended.length < extendedLimit
    ) {
      extended.push(stripScore(item));
    }
  }

  return { popular, extended };
}

export function validateCatalogFiles(params: {
  manifest: CatalogManifest;
  moviesPopular: MediaCard[];
  moviesExtended: MediaCard[];
  animePopular: MediaCard[];
  animeExtended: MediaCard[];
}): string[] {
  const errors: string[] = [];
  const {
    manifest,
    moviesPopular,
    moviesExtended,
    animePopular,
    animeExtended,
  } = params;

  if (!manifest || typeof manifest.version !== 'string' || !manifest.version) {
    errors.push('manifest.json: falta el campo "version".');
  }
  if (
    !manifest?.generatedAt ||
    Number.isNaN(Date.parse(manifest.generatedAt))
  ) {
    errors.push('manifest.json: "generatedAt" no es una fecha ISO válida.');
  }

  if (manifest?.counts?.movies?.popular !== moviesPopular.length) {
    errors.push(
      `manifest.counts.movies.popular (${manifest?.counts?.movies?.popular}) no coincide con data/movies/popular.json (${moviesPopular.length}).`,
    );
  }
  if (manifest?.counts?.movies?.extended !== moviesExtended.length) {
    errors.push(
      `manifest.counts.movies.extended (${manifest?.counts?.movies?.extended}) no coincide con data/movies/extended.json (${moviesExtended.length}).`,
    );
  }
  if (manifest?.counts?.anime?.popular !== animePopular.length) {
    errors.push(
      `manifest.counts.anime.popular (${manifest?.counts?.anime?.popular}) no coincide con data/anime/popular.json (${animePopular.length}).`,
    );
  }
  if (manifest?.counts?.anime?.extended !== animeExtended.length) {
    errors.push(
      `manifest.counts.anime.extended (${manifest?.counts?.anime?.extended}) no coincide con data/anime/extended.json (${animeExtended.length}).`,
    );
  }

  const checkCollection = (
    groups: Array<{ label: string; items: MediaCard[] }>,
    prefix: 'tmdb' | 'anilist',
  ) => {
    const seenIds = new Set<string>();
    for (const group of groups) {
      for (let i = 0; i < group.items.length; i++) {
        const card = group.items[i];
        if (!isValidMediaCard(card, prefix)) {
          errors.push(
            `${group.label}[${i}] (${card?.id ?? 'sin-id'}): esquema MediaCard inválido o URL no HTTPS.`,
          );
          continue;
        }
        if (seenIds.has(card.id)) {
          errors.push(
            `${group.label}[${i}]: ID duplicado "${card.id}" en el catálogo ${prefix}.`,
          );
        }
        seenIds.add(card.id);
      }
    }
  };

  checkCollection(
    [
      { label: 'movies/popular.json', items: moviesPopular },
      { label: 'movies/extended.json', items: moviesExtended },
    ],
    'tmdb',
  );

  checkCollection(
    [
      { label: 'anime/popular.json', items: animePopular },
      { label: 'anime/extended.json', items: animeExtended },
    ],
    'anilist',
  );

  return errors;
}
