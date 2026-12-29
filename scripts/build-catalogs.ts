import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CatalogManifest, MediaCard } from '../src/types/media';
import {
  type BlacklistConfig,
  curateAndPartitionCatalog,
  normalizeAnilistAnime,
  normalizeTmdbMovie,
  type OverridesConfig,
  type RawAnilistMedia,
  type RawTmdbMovie,
  type ScoredMediaCard,
} from './lib/transforms';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CACHE_DIR = path.resolve(ROOT_DIR, 'data-cache');
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const CONFIG_DIR = path.resolve(__dirname, 'config');

const MOVIES_POPULAR_LIMIT = 450;
const MOVIES_POPULAR_MIN_VOTES = 3500;
const MOVIES_EXTENDED_LIMIT = 5550;
const MOVIES_EXTENDED_MIN_VOTES = 500;

const ANIME_POPULAR_LIMIT = 400;
const ANIME_EXTENDED_LIMIT = 2600;

interface TmdbCachePayload {
  fetchedAt: string;
  genres: Record<number, string>;
  movies: RawTmdbMovie[];
}

interface AnilistCachePayload {
  fetchedAt: string;
  media: RawAnilistMedia[];
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
}

function writeJsonFile(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf-8');
}

function main(): void {
  const blacklist = readJsonFile<BlacklistConfig>(
    path.join(CONFIG_DIR, 'blacklist.json'),
    { movies: [], anime: [] },
  );
  const overrides = readJsonFile<OverridesConfig>(
    path.join(CONFIG_DIR, 'overrides.json'),
    { movies: {}, anime: {} },
  );
  const existingManifest = readJsonFile<CatalogManifest>(
    path.join(DATA_DIR, 'manifest.json'),
    {
      version: '0.1.0',
      generatedAt: new Date().toISOString(),
      counts: {
        movies: { popular: 0, extended: 0 },
        anime: { popular: 0, extended: 0 },
      },
    },
  );

  const tmdbCachePath = path.join(CACHE_DIR, 'tmdb-raw.json');
  const anilistCachePath = path.join(CACHE_DIR, 'anilist-raw.json');

  let moviesPopular = readJsonFile<MediaCard[]>(
    path.join(DATA_DIR, 'movies', 'popular.json'),
    [],
  );
  let moviesExtended = readJsonFile<MediaCard[]>(
    path.join(DATA_DIR, 'movies', 'extended.json'),
    [],
  );

  if (fs.existsSync(tmdbCachePath)) {
    const tmdbCache = readJsonFile<TmdbCachePayload>(tmdbCachePath, {
      fetchedAt: '',
      genres: {},
      movies: [],
    });

    const normalizedMovies = tmdbCache.movies
      .map((m) =>
        normalizeTmdbMovie(m, tmdbCache.genres, {
          minVoteCount: MOVIES_EXTENDED_MIN_VOTES,
        }),
      )
      .filter((item): item is ScoredMediaCard => item !== null);

    const partitioned = curateAndPartitionCatalog(normalizedMovies, {
      prefix: 'tmdb',
      blacklist: blacklist.movies,
      overrides: overrides.movies,
      popularLimit: MOVIES_POPULAR_LIMIT,
      minPopularScore: MOVIES_POPULAR_MIN_VOTES,
      extendedLimit: MOVIES_EXTENDED_LIMIT,
    });

    moviesPopular = partitioned.popular;
    moviesExtended = partitioned.extended;

    writeJsonFile(path.join(DATA_DIR, 'movies', 'popular.json'), moviesPopular);
    writeJsonFile(
      path.join(DATA_DIR, 'movies', 'extended.json'),
      moviesExtended,
    );
    console.log(
      `[Build] Películas generadas -> popular: ${moviesPopular.length}, extended: ${moviesExtended.length}`,
    );
  } else {
    console.log(
      '[Build] Aviso: No existe data-cache/tmdb-raw.json; se conservan los documentos actuales de data/movies/.',
    );
  }

  let animePopular = readJsonFile<MediaCard[]>(
    path.join(DATA_DIR, 'anime', 'popular.json'),
    [],
  );
  let animeExtended = readJsonFile<MediaCard[]>(
    path.join(DATA_DIR, 'anime', 'extended.json'),
    [],
  );

  if (fs.existsSync(anilistCachePath)) {
    const anilistCache = readJsonFile<AnilistCachePayload>(anilistCachePath, {
      fetchedAt: '',
      media: [],
    });

    const normalizedAnime = anilistCache.media
      .map((m) => normalizeAnilistAnime(m))
      .filter((item): item is ScoredMediaCard => item !== null);

    const partitioned = curateAndPartitionCatalog(normalizedAnime, {
      prefix: 'anilist',
      blacklist: blacklist.anime,
      overrides: overrides.anime,
      popularLimit: ANIME_POPULAR_LIMIT,
      extendedLimit: ANIME_EXTENDED_LIMIT,
    });

    animePopular = partitioned.popular;
    animeExtended = partitioned.extended;

    writeJsonFile(path.join(DATA_DIR, 'anime', 'popular.json'), animePopular);
    writeJsonFile(path.join(DATA_DIR, 'anime', 'extended.json'), animeExtended);
    console.log(
      `[Build] Anime TV generado (sin secuelas) -> popular: ${animePopular.length}, extended: ${animeExtended.length}`,
    );
  } else {
    console.log(
      '[Build] Aviso: No existe data-cache/anilist-raw.json; se conservan los documentos actuales de data/anime/.',
    );
  }

  const nextManifest: CatalogManifest = {
    version: existingManifest.version || '1.0.0',
    generatedAt: new Date().toISOString(),
    counts: {
      movies: {
        popular: moviesPopular.length,
        extended: moviesExtended.length,
      },
      anime: {
        popular: animePopular.length,
        extended: animeExtended.length,
      },
    },
  };

  writeJsonFile(path.join(DATA_DIR, 'manifest.json'), nextManifest);
  console.log('[Build] data/manifest.json actualizado correctamente.');
}

main();
