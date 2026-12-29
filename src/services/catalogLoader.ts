import type { Difficulty, GameMode, MediaCard } from '@/types/media';

type CatalogChunkKey =
  | 'movies:popular'
  | 'movies:extended'
  | 'anime:popular'
  | 'anime:extended';

export type CatalogChunkLoaders = Record<
  CatalogChunkKey,
  () => Promise<MediaCard[]>
>;

const defaultChunkLoaders: CatalogChunkLoaders = {
  'movies:popular': async () =>
    (await import('@data/movies/popular.json')).default as MediaCard[],
  'movies:extended': async () =>
    (await import('@data/movies/extended.json')).default as MediaCard[],
  'anime:popular': async () =>
    (await import('@data/anime/popular.json')).default as MediaCard[],
  'anime:extended': async () =>
    (await import('@data/anime/extended.json')).default as MediaCard[],
};

const catalogCache = new Map<string, Promise<MediaCard[]>>();
const posterStatusCache = new Map<string, Promise<boolean>>();

function dedupeCardsById(cards: readonly MediaCard[]): MediaCard[] {
  const seen = new Set<string>();
  const unique: MediaCard[] = [];
  for (const card of cards) {
    if (!seen.has(card.id)) {
      seen.add(card.id);
      unique.push(card);
    }
  }
  return unique;
}

/**
 * Carga en memoria los documentos estáticos del repositorio según modo y dificultad.
 * Vite divide cada JSON en un chunk independiente sin realizar llamadas a APIs externas.
 */
export async function loadCatalog(
  mode: GameMode,
  difficulty: Difficulty,
  loaders: CatalogChunkLoaders = defaultChunkLoaders,
): Promise<MediaCard[]> {
  const useDefaultCache = loaders === defaultChunkLoaders;
  const cacheKey = `${mode}:${difficulty}`;

  if (useDefaultCache) {
    const cached = catalogCache.get(cacheKey);
    if (cached) return cached;
  }

  const loadPromise = (async () => {
    const popularKey: CatalogChunkKey = `${mode}:popular`;
    if (difficulty === 'popular') {
      const popular = await loaders[popularKey]();
      return dedupeCardsById(popular);
    }

    const extendedKey: CatalogChunkKey = `${mode}:extended`;
    const [popular, extended] = await Promise.all([
      loaders[popularKey](),
      loaders[extendedKey](),
    ]);
    return dedupeCardsById([...popular, ...extended]);
  })();

  if (useDefaultCache) {
    catalogCache.set(cacheKey, loadPromise);
  }

  return loadPromise;
}

export interface PreloadImageLike {
  onload: (() => void) | null;
  onerror: (() => void) | null;
  src: string;
}

export type ImageFactory = () => PreloadImageLike;

const defaultImageFactory: ImageFactory = () =>
  new Image() as unknown as PreloadImageLike;

/**
 * Precarga silenciosamente la URL de un póster en la caché del navegador.
 * Resuelve `true` si carga bien o `false` si el CDN falla (nunca lanza excepción).
 */
export function preloadPosterUrl(
  url: string,
  imageFactory: ImageFactory = defaultImageFactory,
): Promise<boolean> {
  if (!url || typeof url !== 'string') {
    return Promise.resolve(false);
  }

  const useDefaultCache = imageFactory === defaultImageFactory;
  if (useDefaultCache) {
    const cached = posterStatusCache.get(url);
    if (cached) return cached;
  }

  const promise = new Promise<boolean>((resolve) => {
    try {
      const img = imageFactory();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    } catch {
      resolve(false);
    }
  });

  if (useDefaultCache) {
    posterStatusCache.set(url, promise);
  }

  return promise;
}

/**
 * Precarga en paralelo las siguientes `lookahead` cartas del mazo para que
 * la transición entre turnos sea instantánea.
 */
export function preloadUpcomingPosters(
  cards: readonly MediaCard[],
  lookahead = 2,
  imageFactory: ImageFactory = defaultImageFactory,
): Promise<boolean[]> {
  const slice = cards.slice(0, Math.max(0, lookahead));
  return Promise.all(
    slice.map((card) => preloadPosterUrl(card.posterUrl, imageFactory)),
  );
}

/**
 * Extrae la primera carta del mazo cuyo póster responda correctamente,
 * descartando automáticamente cartas con URL caída sin interrumpir el juego.
 */
export async function pullNextPlayableCard(
  deck: readonly MediaCard[],
  checkPoster: (url: string) => Promise<boolean> = preloadPosterUrl,
): Promise<{
  card: MediaCard | null;
  remainingDeck: MediaCard[];
  skippedIds: string[];
}> {
  const skippedIds: string[] = [];

  for (let i = 0; i < deck.length; i++) {
    const candidate = deck[i];
    const ok = await checkPoster(candidate.posterUrl);
    if (ok) {
      return {
        card: candidate,
        remainingDeck: deck.slice(i + 1),
        skippedIds,
      };
    }
    skippedIds.push(candidate.id);
  }

  return {
    card: null,
    remainingDeck: [],
    skippedIds,
  };
}

export function clearCatalogCache(): void {
  catalogCache.clear();
  posterStatusCache.clear();
}
