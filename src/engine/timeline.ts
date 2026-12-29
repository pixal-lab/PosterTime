import type { MediaCard } from '@/types/media';

/**
 * Verifica si colocar `card` en la ranura `insertIndex` (0..timeline.length)
 * respeta el orden cronológico ascendente de `timeline`.
 *
 * Regla de empates: si el año de `card` es igual al de su vecino izquierdo o
 * derecho inmediato, cuenta automáticamente como posición válida (acierto).
 */
export function isPlacementValid(
  timeline: readonly MediaCard[],
  card: MediaCard,
  insertIndex: number,
): boolean {
  if (
    !Number.isInteger(insertIndex) ||
    insertIndex < 0 ||
    insertIndex > timeline.length
  ) {
    return false;
  }

  if (insertIndex > 0) {
    const leftNeighbor = timeline[insertIndex - 1];
    if (card.year < leftNeighbor.year) {
      return false;
    }
  }

  if (insertIndex < timeline.length) {
    const rightNeighbor = timeline[insertIndex];
    if (card.year > rightNeighbor.year) {
      return false;
    }
  }

  return true;
}

/**
 * Calcula el índice cronológico correcto donde debe insertarse `card`.
 * - Si `attemptedIndex` ya es válido, conserva exactamente esa posición.
 * - Si el jugador falló y hay múltiples cartas con el mismo año que `card`,
 *   elige el borde válido más cercano al intento para un desplazamiento natural.
 */
export function findCorrectInsertIndex(
  timeline: readonly MediaCard[],
  card: MediaCard,
  attemptedIndex?: number,
): number {
  if (
    attemptedIndex !== undefined &&
    isPlacementValid(timeline, card, attemptedIndex)
  ) {
    return attemptedIndex;
  }

  let firstValid = -1;
  let lastValid = -1;

  for (let k = 0; k <= timeline.length; k++) {
    if (isPlacementValid(timeline, card, k)) {
      if (firstValid === -1) firstValid = k;
      lastValid = k;
    }
  }

  // Fallback defensivo en caso de recibir una línea no ordenada
  if (firstValid === -1) {
    const fallbackIdx = timeline.findIndex((item) => item.year >= card.year);
    return fallbackIdx === -1 ? timeline.length : fallbackIdx;
  }

  if (attemptedIndex !== undefined) {
    if (attemptedIndex < firstValid) return firstValid;
    if (attemptedIndex > lastValid) return lastValid;
  }

  return lastValid;
}

/**
 * Inserta una carta en la posición indicada devolviendo un nuevo arreglo inmutable.
 */
export function insertCardAt(
  timeline: readonly MediaCard[],
  card: MediaCard,
  insertIndex: number,
): MediaCard[] {
  const clamped = Math.max(0, Math.min(timeline.length, insertIndex));
  return [...timeline.slice(0, clamped), card, ...timeline.slice(clamped)];
}
