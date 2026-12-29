import { describe, expect, it } from 'vitest';
import {
  buildDailySeed,
  createPrng,
  generateRandomSeed,
  hashSeed,
  shuffleDeck,
} from '../deck';

describe('Motor de barajado y PRNG con semilla (deck)', () => {
  it('genera hashes y secuencias pseudoaleatorias deterministas en [0, 1)', () => {
    expect(hashSeed('2026-12-29:movies')).toBe(hashSeed('2026-12-29:movies'));
    expect(hashSeed('2026-12-29:movies')).not.toBe(
      hashSeed('2026-12-29:anime'),
    );

    const rngA = createPrng('semilla-fija');
    const rngB = createPrng('semilla-fija');
    const rngOther = createPrng('otra-semilla');

    const seqA = Array.from({ length: 10 }, () => rngA());
    const seqB = Array.from({ length: 10 }, () => rngB());
    const seqOther = Array.from({ length: 10 }, () => rngOther());

    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqOther);
    for (const value of seqA) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('construye semillas diarias normalizando la fecha YYYY-MM-DD', () => {
    expect(buildDailySeed('2026-12-29T15:30:00.000Z', 'movies')).toBe(
      '2026-12-29:movies',
    );
  });

  it('genera semillas aleatorias no vacías para partidas libres', () => {
    const s1 = generateRandomSeed();
    const s2 = generateRandomSeed();
    expect(s1.length).toBeGreaterThan(4);
    expect(s1).not.toBe(s2);
  });

  it('baraja con Fisher-Yates de forma inmutable, sin duplicados y determinista por semilla', () => {
    const original = Array.from({ length: 30 }, (_, i) => `card-${i}`);
    const snapshot = [...original];

    const deckA = shuffleDeck(original, '2026-12-29:movies');
    const deckB = shuffleDeck(original, '2026-12-29:movies');
    const deckC = shuffleDeck(original, '2026-12-30:movies');

    expect(original).toEqual(snapshot); // Inmutable
    expect(deckA).toEqual(deckB);
    expect(deckA).not.toEqual(deckC);
    expect(deckA).not.toEqual(original);
    expect([...deckA].sort()).toEqual([...original].sort());
  });
});
