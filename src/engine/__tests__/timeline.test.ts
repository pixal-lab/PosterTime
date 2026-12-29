import { describe, expect, it } from 'vitest';
import type { MediaCard } from '@/types/media';
import {
  findCorrectInsertIndex,
  insertCardAt,
  isPlacementValid,
} from '../timeline';

function makeCard(id: string, year: number): MediaCard {
  return {
    id,
    title: `Obra ${id} (${year})`,
    originalTitle: `Work ${id}`,
    year,
    posterUrl: `https://image.tmdb.org/t/p/w500/${id}.jpg`,
    genres: ['Drama'],
    externalUrl: `https://www.themoviedb.org/movie/${id}`,
  };
}

describe('Validación cronológica y regla de empates (timeline)', () => {
  const baseTimeline = [
    makeCard('1', 1985),
    makeCard('2', 1999),
    makeCard('3', 2014),
  ];

  it('valida inserciones en el extremo izquierdo (0), intermedios y extremo derecho (N)', () => {
    expect(isPlacementValid(baseTimeline, makeCard('old', 1977), 0)).toBe(true);
    expect(isPlacementValid(baseTimeline, makeCard('old', 1977), 1)).toBe(false);

    expect(isPlacementValid(baseTimeline, makeCard('mid', 1994), 1)).toBe(true);
    expect(isPlacementValid(baseTimeline, makeCard('mid', 1994), 2)).toBe(false);

    expect(isPlacementValid(baseTimeline, makeCard('new', 2022), 3)).toBe(true);
    expect(isPlacementValid(baseTimeline, makeCard('new', 2022), 2)).toBe(false);
  });

  it('aplica la regla de empate: mismo año que el vecino izquierdo o derecho es acierto automático', () => {
    const tie1999 = makeCard('tie', 1999);

    // Índice 1: entre 1985 y 1999 -> válido
    expect(isPlacementValid(baseTimeline, tie1999, 1)).toBe(true);
    // Índice 2: entre 1999 y 2014 -> válido
    expect(isPlacementValid(baseTimeline, tie1999, 2)).toBe(true);
    // Índice 0 (antes de 1985) o índice 3 (después de 2014) -> inválido
    expect(isPlacementValid(baseTimeline, tie1999, 0)).toBe(false);
    expect(isPlacementValid(baseTimeline, tie1999, 3)).toBe(false);

    // Si toda la mesa tiene el mismo año, cualquier posición es válida
    const sameYearTimeline = [makeCard('a', 2001), makeCard('b', 2001)];
    expect(isPlacementValid(sameYearTimeline, makeCard('c', 2001), 0)).toBe(true);
    expect(isPlacementValid(sameYearTimeline, makeCard('c', 2001), 1)).toBe(true);
    expect(isPlacementValid(sameYearTimeline, makeCard('c', 2001), 2)).toBe(true);
  });

  it('rechaza índices fuera de rango o no enteros', () => {
    const card = makeCard('x', 2000);
    expect(isPlacementValid(baseTimeline, card, -1)).toBe(false);
    expect(isPlacementValid(baseTimeline, card, 4)).toBe(false);
    expect(isPlacementValid(baseTimeline, card, 1.5)).toBe(false);
  });

  it('calcula el índice real de reubicación manteniendo la línea ordenada', () => {
    // Intento válido se respeta tal cual
    expect(
      findCorrectInsertIndex(baseTimeline, makeCard('tie', 1999), 1),
    ).toBe(1);
    expect(
      findCorrectInsertIndex(baseTimeline, makeCard('tie', 1999), 2),
    ).toBe(2);

    // Fallo colocando obra de 2005 en índice 0 -> debe ir al índice 2 (entre 1999 y 2014)
    expect(
      findCorrectInsertIndex(baseTimeline, makeCard('c2005', 2005), 0),
    ).toBe(2);

    // Fallo colocando obra de 1999 demasiado a la derecha (índice 3) -> elige borde válido más cercano (2)
    expect(
      findCorrectInsertIndex(baseTimeline, makeCard('tieRight', 1999), 3),
    ).toBe(2);

    // Fallo colocando obra de 1999 demasiado a la izquierda (índice 0) -> elige borde válido más cercano (1)
    expect(
      findCorrectInsertIndex(baseTimeline, makeCard('tieLeft', 1999), 0),
    ).toBe(1);
  });

  it('inserta cartas de manera inmutable', () => {
    const next = insertCardAt(baseTimeline, makeCard('m', 1990), 1);
    expect(baseTimeline).toHaveLength(3);
    expect(next.map((c) => c.year)).toEqual([1985, 1990, 1999, 2014]);
  });
});
