import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RawTmdbMovie } from './lib/transforms';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CACHE_DIR = path.resolve(ROOT_DIR, 'data-cache');
const OUTPUT_FILE = path.join(CACHE_DIR, 'tmdb-raw.json');

const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const MIN_VOTE_COUNT = Number(process.env.TMDB_MIN_VOTES ?? 500);
const MIN_RELEASE_DATE = process.env.TMDB_MIN_DATE ?? '1970-01-01';
const MAX_PAGES = Number(process.env.TMDB_MAX_PAGES ?? 300); // ~6000 películas top
const REQUEST_DELAY_MS = 120;

interface TmdbDiscoverResponse {
  page: number;
  total_pages: number;
  total_results: number;
  results: RawTmdbMovie[];
}

interface TmdbGenresResponse {
  genres: Array<{ id: number; name: string }>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function tmdbFetch<T>(
  endpoint: string,
  params: Record<string, string | number | boolean>,
  apiKey: string,
): Promise<T> {
  const url = new URL(`${TMDB_BASE_URL}${endpoint}`);
  const isBearerToken = apiKey.startsWith('eyJ');

  if (!isBearerToken) {
    url.searchParams.set('api_key', apiKey);
  }
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (isBearerToken) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await fetch(url, { headers });
    if (response.status === 429) {
      const retryAfterSec = Number(response.headers.get('Retry-After') ?? 3);
      console.warn(
        `[TMDB] Rate limit alcanzado (429). Esperando ${retryAfterSec}s...`,
      );
      await sleep(retryAfterSec * 1000);
      continue;
    }

    if (!response.ok) {
      const body = await response.text();
      throw new Error(
        `[TMDB] Error HTTP ${response.status} en ${endpoint}: ${body}`,
      );
    }

    return (await response.json()) as T;
  }

  throw new Error(`[TMDB] Falló ${endpoint} tras múltiples reintentos.`);
}

async function main(): Promise<void> {
  const apiKey = process.env.TMDB_API_KEY?.trim();
  if (!apiKey || apiKey === 'tu_clave_aqui') {
    console.error(
      '[TMDB] Falta configurar TMDB_API_KEY en el archivo .env local.\n' +
        'Copia .env.example a .env y coloca tu clave v3 o token de lectura v4 de TMDB.',
    );
    process.exit(1);
  }

  console.log('[TMDB] Obteniendo catálogo de géneros en español...');
  const genresData = await tmdbFetch<TmdbGenresResponse>(
    '/genre/movie/list',
    { language: 'es-ES' },
    apiKey,
  );

  const genreMap: Record<number, string> = {};
  for (const g of genresData.genres) {
    genreMap[g.id] = g.name;
  }

  const baseParams = {
    sort_by: 'vote_count.desc',
    include_adult: false,
    include_video: false,
    'vote_count.gte': MIN_VOTE_COUNT,
    'primary_release_date.gte': MIN_RELEASE_DATE,
  };

  const moviesById = new Map<number, RawTmdbMovie>();
  let totalPages = 1;

  console.log(
    `[TMDB] Extrayendo películas (vote_count >= ${MIN_VOTE_COUNT}, desde ${MIN_RELEASE_DATE})...`,
  );

  for (let page = 1; page <= Math.min(totalPages, MAX_PAGES); page++) {
    const [esPage, enPage] = await Promise.all([
      tmdbFetch<TmdbDiscoverResponse>(
        '/discover/movie',
        { ...baseParams, language: 'es-ES', page },
        apiKey,
      ),
      tmdbFetch<TmdbDiscoverResponse>(
        '/discover/movie',
        { ...baseParams, language: 'en-US', page },
        apiKey,
      ),
    ]);

    totalPages = Math.min(esPage.total_pages, 500);

    const enPosters = new Map<number, string>();
    for (const item of enPage.results) {
      if (item.poster_path) {
        enPosters.set(item.id, item.poster_path);
      }
    }

    for (const movie of esPage.results) {
      moviesById.set(movie.id, {
        ...movie,
        // Priorizar póster internacional/en-US para reducir textos promocionales locales con fechas
        clean_poster_path:
          enPosters.get(movie.id) ?? movie.poster_path ?? null,
      });
    }

    if (page === 1 || page % 10 === 0 || page === Math.min(totalPages, MAX_PAGES)) {
      console.log(
        `[TMDB] Página ${page}/${Math.min(totalPages, MAX_PAGES)} procesada (${moviesById.size} películas acumuladas)`,
      );
    }

    await sleep(REQUEST_DELAY_MS);
  }

  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const payload = {
    fetchedAt: new Date().toISOString(),
    genres: genreMap,
    movies: Array.from(moviesById.values()),
  };
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(payload, null, 2) + '\n', 'utf-8');

  console.log(
    `[TMDB] Extracción completada: ${moviesById.size} películas guardadas en data-cache/tmdb-raw.json`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
