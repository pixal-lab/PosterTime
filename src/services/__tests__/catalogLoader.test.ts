import { beforeEach, describe, expect, it } from 'vitest';
import type { MediaCard } from '@/types/media';
import {
  type CatalogChunkLoaders,
  clearCatalogCache,
  loadCatalog,
  type PreloadImageLike,
  preloadPosterUrl,
  preloadUpcomingPosters,
  pullNextPlayableCard,
} from '../catalogLoader';

const makeCard = (id: string, posterUrl: string): MediaCard => ({
  id,
  title: `Obra ${id}`,
  originalTitle: `Work ${id}`,
  year: 2000,
  posterUrl,
  genres: ['Acción'],
  externalUrl: `https://www.themoviedb.org/movie/${id}`,
});

describe('Servicio de catálogos estáticos y precarga de pósteres (catalogLoader)', () => {
  beforeEach(() => {
    clearCatalogCache();
  });

  it('carga popular o combina popular + extended deduplicando por ID', async () => {
    const mockLoaders: CatalogChunkLoaders = {
      'movies:popular': async () => [
        makeCard('tmdb-1', 'https://image.tmdb.org/t/p/w500/1.jpg'),
        makeCard('tmdb-2', 'https://image.tmdb.org/t/p/w500/2.jpg'),
      ],
      'movies:extended': async () => [
        makeCard('tmdb-2', 'https://image.tmdb.org/t/p/w500/2.jpg'), // duplicado
        makeCard('tmdb-3', 'https://image.tmdb.org/t/p/w500/3.jpg'),
      ],
      'anime:popular': async () => [
        makeCard('anilist-10', 'https://s4.anilist.co/cover/10.jpg'),
      ],
      'anime:extended': async () => [
        makeCard('anilist-20', 'https://s4.anilist.co/cover/20.jpg'),
      ],
    };

    const popularOnly = await loadCatalog('movies', 'popular', mockLoaders);
    expect(popularOnly.map((c) => c.id)).toEqual(['tmdb-1', 'tmdb-2']);

    const allMovies = await loadCatalog('movies', 'all', mockLoaders);
    expect(allMovies.map((c) => c.id)).toEqual(['tmdb-1', 'tmdb-2', 'tmdb-3']);
  });

  it('carga correctamente los documentos reales del repositorio en data/', async () => {
    const realMoviesAll = await loadCatalog('movies', 'all');
    const realAnimeAll = await loadCatalog('anime', 'all');

    expect(realMoviesAll.length).toBeGreaterThan(450);
    expect(realAnimeAll.length).toBeGreaterThan(400);
    // Verifica que la segunda llamada retorna desde la caché en memoria
    const cachedRef = await loadCatalog('movies', 'all');
    expect(cachedRef).toEqual(realMoviesAll);
  });

  it('precarga URLs de pósteres resolviendo true en onload y false en onerror sin lanzar errores', async () => {
    const createMockImage = (failSubstring: string) => (): PreloadImageLike => {
      const img: PreloadImageLike = {
        onload: null,
        onerror: null,
        src: '',
      };
      return new Proxy(img, {
        set(target, prop, value) {
          Reflect.set(target, prop, value);
          if (prop === 'src') {
            queueMicrotask(() => {
              if (String(value).includes(failSubstring)) {
                target.onerror?.();
              } else {
                target.onload?.();
              }
            });
          }
          return true;
        },
      });
    };

    const factory = createMockImage('broken');

    expect(await preloadPosterUrl('', factory)).toBe(false);
    expect(
      await preloadPosterUrl('https://image.tmdb.org/t/p/w500/ok.jpg', factory),
    ).toBe(true);
    expect(
      await preloadPosterUrl(
        'https://image.tmdb.org/t/p/w500/broken.jpg',
        factory,
      ),
    ).toBe(false);

    const upcoming = [
      makeCard('1', 'https://image.tmdb.org/t/p/w500/ok1.jpg'),
      makeCard('2', 'https://image.tmdb.org/t/p/w500/broken2.jpg'),
      makeCard('3', 'https://image.tmdb.org/t/p/w500/ok3.jpg'),
    ];
    const results = await preloadUpcomingPosters(upcoming, 2, factory);
    expect(results).toEqual([true, false]);
  });

  it('pullNextPlayableCard salta automáticamente cartas cuyo póster esté caído', async () => {
    const deck = [
      makeCard('dead-1', 'https://cdn.example/dead1.jpg'),
      makeCard('dead-2', 'https://cdn.example/dead2.jpg'),
      makeCard('alive-3', 'https://cdn.example/alive3.jpg'),
      makeCard('alive-4', 'https://cdn.example/alive4.jpg'),
    ];

    const result = await pullNextPlayableCard(deck, async (url) =>
      url.includes('alive'),
    );

    expect(result.card?.id).toBe('alive-3');
    expect(result.skippedIds).toEqual(['dead-1', 'dead-2']);
    expect(result.remainingDeck.map((c) => c.id)).toEqual(['alive-4']);
  });
});
