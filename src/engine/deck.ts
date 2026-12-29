/**
 * Convierte cualquier semilla (texto como "2026-12-29:movies" o número) en un
 * entero sin signo de 32 bits no nulo con buena distribución de bits (xmur3).
 */
export function hashSeed(seed: string | number): number {
  const text = String(seed);
  let h = 1779033703 ^ text.length;

  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }

  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  const result = (h ^ (h >>> 16)) >>> 0;

  return result === 0 ? 0x6d2b79f5 : result;
}

/**
 * Generador pseudoaleatorio determinista de 32 bits (mulberry32).
 * Devuelve números flotantes uniformes en el rango [0, 1).
 */
export function createPrng(seed: string | number): () => number {
  let state = hashSeed(seed);

  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Genera una semilla aleatoria para partidas libres (MVP).
 */
export function generateRandomSeed(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buffer = new Uint32Array(2);
    crypto.getRandomValues(buffer);
    return `${buffer[0].toString(36)}-${buffer[1].toString(36)}`;
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Genera la semilla determinista del Modo Diario (V1.0) en formato YYYY-MM-DD:<modo>.
 */
export function buildDailySeed(dateIso: string, mode: string): string {
  const cleanDate = dateIso.trim().slice(0, 10);
  return `${cleanDate}:${mode}`;
}

/**
 * Baraja un arreglo de forma inmutable mediante Fisher-Yates usando una semilla.
 */
export function shuffleDeck<T>(
  items: readonly T[],
  seed: string | number = generateRandomSeed(),
): T[] {
  const copy = [...items];
  const nextRandom = createPrng(seed);

  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }

  return copy;
}
