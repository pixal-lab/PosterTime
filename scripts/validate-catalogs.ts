import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CatalogManifest, MediaCard } from '../src/types/media';
import { validateCatalogFiles } from './lib/transforms';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.resolve(ROOT_DIR, 'data');

function readRequiredJson<T>(relativePath: string): T {
  const fullPath = path.join(DATA_DIR, relativePath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`No existe el documento requerido: data/${relativePath}`);
  }
  return JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as T;
}

async function verifyUrlsReachable(cards: MediaCard[]): Promise<string[]> {
  const failures: string[] = [];
  const batchSize = 20;

  console.log(
    `[Validate] Verificando disponibilidad HTTP de ${cards.length} URLs de pósteres...`,
  );

  for (let i = 0; i < cards.length; i += batchSize) {
    const batch = cards.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map(async (card) => {
        try {
          const res = await fetch(card.posterUrl, { method: 'HEAD' });
          if (!res.ok) {
            return `${card.id} (${card.title}): HTTP ${res.status} -> ${card.posterUrl}`;
          }
          return null;
        } catch (err) {
          return `${card.id} (${card.title}): fallo de red (${String(err)}) -> ${card.posterUrl}`;
        }
      }),
    );

    for (const failure of results) {
      if (failure) failures.push(failure);
    }
  }

  return failures;
}

async function main(): Promise<void> {
  const checkUrls = process.argv.includes('--check-urls');

  const manifest = readRequiredJson<CatalogManifest>('manifest.json');
  const moviesPopular = readRequiredJson<MediaCard[]>('movies/popular.json');
  const moviesExtended = readRequiredJson<MediaCard[]>('movies/extended.json');
  const animePopular = readRequiredJson<MediaCard[]>('anime/popular.json');
  const animeExtended = readRequiredJson<MediaCard[]>('anime/extended.json');

  const errors = validateCatalogFiles({
    manifest,
    moviesPopular,
    moviesExtended,
    animePopular,
    animeExtended,
  });

  if (errors.length > 0) {
    console.error('[Validate] Se encontraron errores en los documentos de data/:');
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log('[Validate] Esquema e integridad de catálogos OK:');
  console.log(
    `  - Películas: ${moviesPopular.length} populares + ${moviesExtended.length} extendidas`,
  );
  console.log(
    `  - Anime TV:  ${animePopular.length} populares + ${animeExtended.length} extendidas`,
  );

  if (checkUrls) {
    const allCards = [
      ...moviesPopular,
      ...moviesExtended,
      ...animePopular,
      ...animeExtended,
    ];
    const urlFailures = await verifyUrlsReachable(allCards);
    if (urlFailures.length > 0) {
      console.error(
        `[Validate] ${urlFailures.length} URLs de pósteres no respondieron HTTP 200:`,
      );
      for (const fail of urlFailures) {
        console.error(`  - ${fail}`);
      }
      process.exit(1);
    }
    console.log('[Validate] Todas las URLs de pósteres respondieron correctamente.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
