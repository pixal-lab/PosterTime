import { describe, expect, it } from 'vitest';
import { createDailySession, placeCurrentCard } from '@/engine/gameSession';
import {
  computeDailyAccuracy,
  loadDailySession,
  loadDailyStats,
  recordDailyResult,
  saveDailySession,
  type StorageLike,
} from '../dailyStorage';
import type { GameSessionState } from '@/types/game';
import type { MediaCard } from '@/types/media';

function createMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const catalog: MediaCard[] = Array.from({ length: 60 }, (_, i) => ({
  id: `c-${i}`,
  title: `Carta ${i}`,
  originalTitle: `Card ${i}`,
  year: 1950 + i,
  posterUrl: `https://img.test/${i}.jpg`,
  genres: [],
  externalUrl: `https://ext.test/${i}`,
}));

/** Juega un reto completo: `misses` errores al inicio y luego aciertos hasta terminar. */
function playDaily(dateIso: string, misses: number): GameSessionState {
  let s = createDailySession(catalog, 'movies', dateIso, {
    targetScore: 3,
    initialLives: 3,
  });
  let missed = 0;
  while (s.status === 'playing' && s.currentCard) {
    const card = s.currentCard;
    const correct = s.timeline.findIndex((c) => c.year >= card.year);
    const correctIdx = correct === -1 ? s.timeline.length : correct;
    const wrongIdx = correctIdx === 0 ? s.timeline.length : 0;
    s = placeCurrentCard(s, missed < misses ? wrongIdx : correctIdx);
    missed += 1;
  }
  return s;
}

describe('dailyStorage', () => {
  it('guarda y recupera el reto del día solo para su fecha y modo', () => {
    const storage = createMemoryStorage();
    const s = createDailySession(catalog, 'movies', '2026-12-29');
    saveDailySession(s, storage);

    const loaded = loadDailySession('movies', '2026-12-29', storage);
    expect(loaded?.currentCard?.id).toBe(s.currentCard?.id);
    expect(loaded?.upcomingDeck.length).toBeLessThanOrEqual(30);
    expect(loadDailySession('movies', '2026-12-30', storage)).toBeNull();
    expect(loadDailySession('anime', '2026-12-29', storage)).toBeNull();
  });

  it('descarta el mazo pendiente al guardar un reto terminado', () => {
    const storage = createMemoryStorage();
    const finished = playDaily('2026-12-29', 0);
    saveDailySession(finished, storage);
    expect(
      loadDailySession('movies', '2026-12-29', storage)?.upcomingDeck,
    ).toEqual([]);
  });

  it('acumula racha en días consecutivos, es idempotente y la reinicia tras saltar un día', () => {
    const storage = createMemoryStorage();

    let stats = recordDailyResult(playDaily('2026-12-29', 0), storage);
    expect(stats).toMatchObject({ played: 1, wins: 1, currentStreak: 1 });

    // Registrar dos veces el mismo día no cambia nada
    stats = recordDailyResult(playDaily('2026-12-29', 0), storage);
    expect(stats.played).toBe(1);

    stats = recordDailyResult(playDaily('2026-12-30', 3), storage);
    expect(stats).toMatchObject({
      played: 2,
      wins: 1,
      currentStreak: 2,
      maxStreak: 2,
    });
    expect(stats.totalTurns).toBe(6);
    expect(stats.totalHits).toBe(3);
    expect(computeDailyAccuracy(stats)).toBe(50);

    // Al día siguiente la racha sigue viva; dos días después se muestra rota
    expect(loadDailyStats('movies', '2026-12-31', storage).currentStreak).toBe(2);
    expect(loadDailyStats('movies', '2027-01-01', storage).currentStreak).toBe(0);

    stats = recordDailyResult(playDaily('2027-01-02', 0), storage);
    expect(stats).toMatchObject({ currentStreak: 1, maxStreak: 2, played: 3 });
  });

  it('tolera almacenamiento ausente o corrupto', () => {
    const storage = createMemoryStorage();
    storage.setItem('postertime:daily:stats:movies', '{no-json');
    storage.setItem('postertime:daily:session:movies', '"texto"');
    expect(loadDailyStats('movies', '2026-12-29', storage).played).toBe(0);
    expect(loadDailySession('movies', '2026-12-29', storage)).toBeNull();
    expect(loadDailyStats('movies', '2026-12-29', null).played).toBe(0);
    expect(() => saveDailySession(playDaily('2026-12-29', 0), null)).not.toThrow();
  });
});
