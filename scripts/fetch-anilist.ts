import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RawAnilistMedia } from './lib/transforms';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CACHE_DIR = path.resolve(ROOT_DIR, 'data-cache');
const OUTPUT_FILE = path.join(CACHE_DIR, 'anilist-raw.json');

const ANILIST_GRAPHQL_URL = 'https://graphql.anilist.co';
const PER_PAGE = 50;
const MAX_PAGES = Number(process.env.ANILIST_MAX_PAGES ?? 90); // Top 4500 entradas TV (~3000 tras filtrar secuelas)
const REQUEST_DELAY_MS = 750; // < 80 req/min (límite público AniList: 90 req/min)

const QUERY = `
query FetchPopularTvAnime($page: Int!, $perPage: Int!) {
  Page(page: $page, perPage: $perPage) {
    pageInfo {
      currentPage
      hasNextPage
      lastPage
    }
    media(type: ANIME, format: TV, sort: POPULARITY_DESC, isAdult: false) {
      id
      title {
        romaji
        english
        native
      }
      startDate {
        year
      }
      coverImage {
        extraLarge
        large
      }
      genres
      tags {
        name
      }
      popularity
      relations {
        edges {
          relationType(version: 2)
          node {
            id
            type
            format
          }
        }
      }
    }
  }
}
`;

interface AnilistPageResponse {
  data?: {
    Page: {
      pageInfo: {
        currentPage: number;
        hasNextPage: boolean;
        lastPage: number;
      };
      media: RawAnilistMedia[];
    };
  };
  errors?: Array<{ message: string }>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchAnilistPage(page: number): Promise<{
  hasNextPage: boolean;
  media: RawAnilistMedia[];
}> {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const response = await fetch(ANILIST_GRAPHQL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        query: QUERY,
        variables: { page, perPage: PER_PAGE },
      }),
    });

    if (response.status === 429) {
      const retryAfterSec = Number(response.headers.get('Retry-After') ?? 15);
      console.warn(
        `[AniList] Rate limit (429) en página ${page}. Esperando ${retryAfterSec}s...`,
      );
      await sleep(retryAfterSec * 1000);
      continue;
    }

    if (!response.ok) {
      const text = await response.text();
      throw new Error(
        `[AniList] Error HTTP ${response.status} en página ${page}: ${text}`,
      );
    }

    const json = (await response.json()) as AnilistPageResponse;
    if (json.errors?.length) {
      throw new Error(
        `[AniList] Error GraphQL: ${json.errors.map((e) => e.message).join('; ')}`,
      );
    }

    const pageData = json.data?.Page;
    if (!pageData) {
      throw new Error(`[AniList] Respuesta sin datos en página ${page}.`);
    }

    return {
      hasNextPage: pageData.pageInfo.hasNextPage,
      media: pageData.media,
    };
  }

  throw new Error(`[AniList] No se pudo obtener la página ${page} tras varios reintentos.`);
}

async function main(): Promise<void> {
  console.log(
    `[AniList] Extrayendo hasta ${MAX_PAGES} páginas (${MAX_PAGES * PER_PAGE} series TV ordenadas por popularidad)...`,
  );

  const collected: RawAnilistMedia[] = [];

  for (let page = 1; page <= MAX_PAGES; page++) {
    const { hasNextPage, media } = await fetchAnilistPage(page);
    collected.push(...media);

    if (page === 1 || page % 5 === 0 || !hasNextPage || page === MAX_PAGES) {
      console.log(
        `[AniList] Página ${page}/${MAX_PAGES} recibida (${collected.length} entradas crudas acumuladas)`,
      );
    }

    if (!hasNextPage) break;
    await sleep(REQUEST_DELAY_MS);
  }

  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const payload = {
    fetchedAt: new Date().toISOString(),
    media: collected,
  };
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(payload, null, 2) + '\n', 'utf-8');

  console.log(
    `[AniList] Extracción completada: ${collected.length} registros guardados en data-cache/anilist-raw.json`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
