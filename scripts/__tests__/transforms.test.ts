import { describe, expect, it } from 'vitest';
import {
  curateAndPartitionCatalog,
  extractYearFromDate,
  isAnimeSequel,
  isValidHttpsUrl,
  normalizeAnilistAnime,
  normalizeTmdbMovie,
  type RawAnilistMedia,
  type RawTmdbMovie,
  validateCatalogFiles,
} from '../lib/transforms';

describe('Utilidades base (URLs y fechas)', () => {
  it('valida exclusivamente URLs HTTPS bien formadas', () => {
    expect(
      isValidHttpsUrl('https://image.tmdb.org/t/p/w500/poster.jpg'),
    ).toBe(true);
    expect(isValidHttpsUrl('http://image.tmdb.org/t/p/w500/poster.jpg')).toBe(
      false,
    );
    expect(isValidHttpsUrl('https://image.tmdb.org/')).toBe(false);
    expect(isValidHttpsUrl('no-es-url')).toBe(false);
  });

  it('extrae correctamente el año dentro del rango permitido', () => {
    expect(extractYearFromDate('1999-03-31', 1970, 2027)).toBe(1999);
    expect(extractYearFromDate('1968-04-02', 1970, 2027)).toBeNull();
    expect(extractYearFromDate('', 1970, 2027)).toBeNull();
    expect(extractYearFromDate(null, 1970, 2027)).toBeNull();
  });
});

describe('Filtro anti-secuelas y normalización de Anime (AniList)', () => {
  const baseAnime: RawAnilistMedia = {
    id: 16498,
    title: {
      romaji: 'Shingeki no Kyojin',
      english: 'Attack on Titan',
      native: '進撃の巨人',
    },
    startDate: { year: 2013 },
    coverImage: {
      extraLarge:
        'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx16498.jpg',
    },
    genres: ['Action', 'Drama', 'Fantasy'],
    popularity: 850000,
    relations: {
      edges: [
        {
          relationType: 'ADAPTATION',
          node: { id: 53390, type: 'MANGA', format: 'MANGA' },
        },
        {
          relationType: 'SEQUEL',
          node: { id: 20958, type: 'ANIME', format: 'TV' },
        },
      ],
    },
  };

  it('conserva la Temporada 1 aunque tenga adaptación de manga y secuelas posteriores', () => {
    expect(isAnimeSequel(baseAnime)).toBe(false);
    const card = normalizeAnilistAnime(baseAnime);
    expect(card).not.toBeNull();
    expect(card).toMatchObject({
      id: 'anilist-16498',
      title: 'Attack on Titan',
      originalTitle: 'Shingeki no Kyojin',
      year: 2013,
      genres: ['Acción', 'Drama', 'Fantasía'],
      externalUrl: 'https://anilist.co/anime/16498',
      score: 850000,
    });
  });

  it('descarta automáticamente cualquier temporada o parte con PREQUEL de tipo ANIME', () => {
    const season2: RawAnilistMedia = {
      ...baseAnime,
      id: 20958,
      startDate: { year: 2017 },
      relations: {
        edges: [
          {
            relationType: 'PREQUEL',
            node: { id: 16498, type: 'ANIME', format: 'TV' },
          },
        ],
      },
    };

    expect(isAnimeSequel(season2)).toBe(true);
    expect(normalizeAnilistAnime(season2)).toBeNull();
  });

  it('no descarta un anime si la relación PREQUEL apunta a material impreso (MANGA/NOVEL)', () => {
    const mangaPrequel: RawAnilistMedia = {
      ...baseAnime,
      relations: {
        edges: [
          {
            relationType: 'PREQUEL',
            node: { id: 999, type: 'MANGA', format: 'NOVEL' },
          },
        ],
      },
    };

    expect(isAnimeSequel(mangaPrequel)).toBe(false);
    expect(normalizeAnilistAnime(mangaPrequel)).not.toBeNull();
  });
});

describe('Normalización de Películas (TMDB)', () => {
  const genreMap = { 28: 'Acción', 878: 'Ciencia ficción' };

  const matrixRaw: RawTmdbMovie = {
    id: 603,
    title: 'Matrix',
    original_title: 'The Matrix',
    release_date: '1999-03-31',
    poster_path: '/localized-es.jpg',
    clean_poster_path: '/clean-intl.jpg',
    genre_ids: [28, 878],
    vote_count: 25000,
  };

  it('prioriza clean_poster_path sobre poster_path localizado y mapea géneros', () => {
    const card = normalizeTmdbMovie(matrixRaw, genreMap);
    expect(card).toEqual({
      id: 'tmdb-603',
      title: 'Matrix',
      originalTitle: 'The Matrix',
      year: 1999,
      posterUrl: 'https://image.tmdb.org/t/p/w500/clean-intl.jpg',
      genres: ['Acción', 'Ciencia ficción'],
      externalUrl: 'https://www.themoviedb.org/movie/603',
      score: 25000,
    });
  });

  it('descarta películas por debajo del umbral de votos o sin póster', () => {
    expect(
      normalizeTmdbMovie({ ...matrixRaw, vote_count: 400 }, genreMap),
    ).toBeNull();
    expect(
      normalizeTmdbMovie(
        { ...matrixRaw, poster_path: null, clean_poster_path: null },
        genreMap,
      ),
    ).toBeNull();
  });
});

describe('Curaduría (blacklist, overrides, deduplicación y particionado)', () => {
  const sampleItems = [
    {
      id: 'tmdb-1',
      title: 'Película Top 1',
      originalTitle: 'Top 1',
      year: 2001,
      posterUrl: 'https://image.tmdb.org/t/p/w500/1.jpg',
      genres: ['Drama'],
      externalUrl: 'https://www.themoviedb.org/movie/1',
      score: 10000,
    },
    {
      id: 'tmdb-2',
      title: 'Película Baneada',
      originalTitle: 'Banned',
      year: 2005,
      posterUrl: 'https://image.tmdb.org/t/p/w500/2.jpg',
      genres: ['Drama'],
      externalUrl: 'https://www.themoviedb.org/movie/2',
      score: 9000,
    },
    {
      id: 'tmdb-3',
      title: 'Título Erróneo',
      originalTitle: 'Movie 3',
      year: 1994,
      posterUrl: 'https://image.tmdb.org/t/p/w500/3.jpg',
      genres: ['Acción'],
      externalUrl: 'https://www.themoviedb.org/movie/3',
      score: 5000,
    },
    {
      id: 'tmdb-4',
      title: 'Película Extendida',
      originalTitle: 'Extended',
      year: 1985,
      posterUrl: 'https://image.tmdb.org/t/p/w500/4.jpg',
      genres: ['Comedia'],
      externalUrl: 'https://www.themoviedb.org/movie/4',
      score: 1800,
    },
    // Duplicado con menor score
    {
      id: 'tmdb-1',
      title: 'Película Top 1 Vieja',
      originalTitle: 'Top 1',
      year: 2001,
      posterUrl: 'https://image.tmdb.org/t/p/w500/1.jpg',
      genres: ['Drama'],
      externalUrl: 'https://www.themoviedb.org/movie/1',
      score: 5000,
    },
  ];

  it('aplica blacklist (con o sin prefijo), overrides, deduplica y separa popular/extended', () => {
    const { popular, extended } = curateAndPartitionCatalog(sampleItems, {
      prefix: 'tmdb',
      blacklist: ['2'], // Sin prefijo también debe coincidir con tmdb-2
      overrides: {
        'tmdb-3': { title: 'Título Corregido', year: 1995 },
      },
      popularLimit: 2,
      minPopularScore: 3500,
    });

    expect(popular).toHaveLength(2);
    expect(popular.map((c) => c.id)).toEqual(['tmdb-1', 'tmdb-3']);
    expect(popular[1].title).toBe('Título Corregido');
    expect(popular[1].year).toBe(1995);
    expect('score' in popular[0]).toBe(false);

    expect(extended).toHaveLength(1);
    expect(extended[0].id).toBe('tmdb-4');
  });
});

describe('Validador de archivos de catálogo', () => {
  it('detecta desajustes de manifest e IDs duplicados entre popular y extended', () => {
    const duplicateCard = {
      id: 'tmdb-603',
      title: 'Matrix',
      originalTitle: 'The Matrix',
      year: 1999,
      posterUrl: 'https://image.tmdb.org/t/p/w500/matrix.jpg',
      genres: ['Acción'],
      externalUrl: 'https://www.themoviedb.org/movie/603',
    };

    const errors = validateCatalogFiles({
      manifest: {
        version: '0.1.0',
        generatedAt: '2026-12-29T00:00:00.000Z',
        counts: {
          movies: { popular: 99, extended: 1 },
          anime: { popular: 0, extended: 0 },
        },
      },
      moviesPopular: [duplicateCard],
      moviesExtended: [duplicateCard],
      animePopular: [],
      animeExtended: [],
    });

    expect(errors.some((e) => e.includes('manifest.counts.movies.popular'))).toBe(
      true,
    );
    expect(errors.some((e) => e.includes('ID duplicado "tmdb-603"'))).toBe(true);
  });
});
