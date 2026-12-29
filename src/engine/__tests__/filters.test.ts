import { describe, expect, it } from 'vitest';
import {
  countCustomSettings,
  DEFAULT_MATCH_SETTINGS,
  EMPTY_GAME_FILTERS,
  filterCatalog,
  formatFilterSummary,
  sanitizeFiltersForMode,
} from '../filters';
import type { MediaCard } from '@/types/media';

const animeSample: MediaCard[] = [
  {
    id: 'anilist-1',
    title: 'Shonen Clásico',
    originalTitle: 'Classic Shonen',
    year: 1995,
    posterUrl: 'https://img.test/1.jpg',
    genres: ['Acción', 'Aventura'],
    demographics: ['Shonen'],
    externalUrl: 'https://anilist.co/anime/1',
  },
  {
    id: 'anilist-2',
    title: 'Seinen Oscuro',
    originalTitle: 'Dark Seinen',
    year: 2006,
    posterUrl: 'https://img.test/2.jpg',
    genres: ['Misterio', 'Terror'],
    demographics: ['Seinen'],
    externalUrl: 'https://anilist.co/anime/2',
  },
  {
    id: 'anilist-3',
    title: 'Shoujo Moderno',
    originalTitle: 'Modern Shoujo',
    year: 2022,
    posterUrl: 'https://img.test/3.jpg',
    genres: ['Romance', 'Comedia'],
    demographics: ['Shoujo'],
    externalUrl: 'https://anilist.co/anime/3',
  },
  {
    id: 'anilist-4',
    title: 'Mecha 2010s',
    originalTitle: 'Mecha 2010s',
    year: 2014,
    posterUrl: 'https://img.test/4.jpg',
    genres: ['Acción', 'Mecha'],
    demographics: ['Shonen', 'Seinen'],
    externalUrl: 'https://anilist.co/anime/4',
  },
];

describe('filtros de partida', () => {
  it('devuelve todo el catálogo sin filtros activos', () => {
    expect(filterCatalog(animeSample, 'anime', EMPTY_GAME_FILTERS)).toHaveLength(4);
  });

  it('filtra por década (OR dentro del grupo)', () => {
    const res = filterCatalog(animeSample, 'anime', {
      ...EMPTY_GAME_FILTERS,
      decades: ['pre2000', '2020s'],
    });
    expect(res.map((c) => c.id)).toEqual(['anilist-1', 'anilist-3']);
  });

  it('filtra por demografía en modo anime e ignora demografías en películas', () => {
    const animeRes = filterCatalog(animeSample, 'anime', {
      ...EMPTY_GAME_FILTERS,
      demographics: ['Seinen'],
    });
    expect(animeRes.map((c) => c.id)).toEqual(['anilist-2', 'anilist-4']);

    const moviesRes = filterCatalog(animeSample, 'movies', {
      ...EMPTY_GAME_FILTERS,
      demographics: ['Seinen'],
    });
    expect(moviesRes).toHaveLength(4);
  });

  it('combina década, género y demografía con AND entre grupos', () => {
    const res = filterCatalog(animeSample, 'anime', {
      decades: ['2010s'],
      genres: ['Acción', 'Romance'],
      demographics: ['Shonen'],
    });
    expect(res.map((c) => c.id)).toEqual(['anilist-4']);
  });

  it('limpia filtros inválidos al cambiar de modo y formatea el resumen', () => {
    const sanitized = sanitizeFiltersForMode('movies', {
      decades: ['pre2000', '1990s'],
      genres: ['Mecha', 'Terror'],
      demographics: ['Shonen'],
    });
    expect(sanitized).toEqual({
      decades: ['1990s'],
      genres: ['Terror'],
      demographics: [],
    });

    expect(
      formatFilterSummary('anime', {
        decades: ['pre2000'],
        genres: ['Acción'],
        demographics: ['Shonen'],
      }),
    ).toBe('Pre-2000 · Shonen · Acción');

    expect(
      countCustomSettings('anime', {
        ...DEFAULT_MATCH_SETTINGS,
        targetScore: 5,
        filters: { decades: ['2000s'], genres: [], demographics: ['Seinen'] },
      }),
    ).toBe(3);
  });
});
