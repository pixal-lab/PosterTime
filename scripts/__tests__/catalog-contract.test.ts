import { describe, expect, it } from 'vitest';
import animeExtendedData from '@data/anime/extended.json';
import animePopularData from '@data/anime/popular.json';
import manifestData from '@data/manifest.json';
import moviesExtendedData from '@data/movies/extended.json';
import moviesPopularData from '@data/movies/popular.json';
import type { CatalogManifest, MediaCard } from '@/types/media';
import { validateCatalogFiles } from '../lib/transforms';

describe('Contrato de integridad sobre los documentos reales de data/', () => {
  it('data/manifest.json y todos los catálogos cumplen el esquema sin duplicados ni URLs inválidas', () => {
    const errors = validateCatalogFiles({
      manifest: manifestData as CatalogManifest,
      moviesPopular: moviesPopularData as MediaCard[],
      moviesExtended: moviesExtendedData as MediaCard[],
      animePopular: animePopularData as MediaCard[],
      animeExtended: animeExtendedData as MediaCard[],
    });

    expect(errors).toEqual([]);
  }, 20_000);
});
