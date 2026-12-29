import { describe, expect, it } from 'vitest';
import {
  createTimedSession,
  formatDurationLabel,
  formatShareResult,
  formatTimer,
  placeCurrentCard,
  tickTimedSession,
} from '../gameSession';
import type { MediaCard } from '@/types/media';

const catalog: MediaCard[] = Array.from({ length: 20 }, (_, i) => ({
  id: `t-${i}`,
  title: `Carta ${i}`,
  originalTitle: `Card ${i}`,
  year: 1980 + i,
  posterUrl: `https://img.test/${i}.jpg`,
  genres: [],
  externalUrl: `https://ext.test/${i}`,
}));

describe('modo contrarreloj', () => {
  it('inicia con vidas infinitas y la duración elegida', () => {
    const s = createTimedSession(catalog, 'movies', 'popular', 60, {
      seed: 't-seed',
    });
    expect(s.variant).toBe('timed');
    expect(s.lives).toBe(Number.POSITIVE_INFINITY);
    expect(s.maxLives).toBe(Number.POSITIVE_INFINITY);
    expect(s.timeLimitSeconds).toBe(60);
    expect(s.timeRemainingSeconds).toBe(60);
    expect(s.status).toBe('playing');
  });

  it('no descuenta vidas ni agrega errores a la línea al fallar, y suma 1 punto por cada acierto', () => {
    let s = createTimedSession(catalog, 'movies', 'popular', 30, {
      seed: 't-play',
    });

    const initialTimelineLength = s.timeline.length;
    // Forzar un fallo
    const wrongIdx = s.currentCard!.year < s.timeline[0].year ? 1 : 0;
    const missedCardId = s.currentCard!.id;
    s = placeCurrentCard(s, wrongIdx);
    expect(s.lives).toBe(Number.POSITIVE_INFINITY);
    expect(s.score).toBe(0);
    expect(s.status).toBe('playing');
    expect(s.timeline).toHaveLength(initialTimelineLength);
    expect(s.timeline.some((c) => c.id === missedCardId)).toBe(false);

    // Acertar los 2 siguientes
    for (let i = 0; i < 2; i++) {
      const card = s.currentCard!;
      const idx = s.timeline.findIndex((c) => c.year >= card.year);
      s = placeCurrentCard(s, idx === -1 ? s.timeline.length : idx);
    }
    expect(s.score).toBe(2);
    expect(s.lives).toBe(Number.POSITIVE_INFINITY);
    expect(s.timeline).toHaveLength(initialTimelineLength + 2);
    expect(s.status).toBe('playing');
  });

  it('termina con estado finished al agotarse el tiempo y genera texto compartible', () => {
    let s = createTimedSession(catalog, 'anime', 'all', 120, {
      seed: 't-end',
    });
    s = tickTimedSession(s, 119);
    expect(s.timeRemainingSeconds).toBe(1);
    expect(s.status).toBe('playing');

    s = tickTimedSession(s, 1);
    expect(s.timeRemainingSeconds).toBe(0);
    expect(s.status).toBe('finished');

    const text = formatShareResult(s);
    expect(text).toContain('Contrarreloj');
    expect(text).toContain('2 min');
    expect(text).toContain('∞ vidas');
  });

  it('formatea correctamente el reloj y las etiquetas de duración', () => {
    expect(formatTimer(30)).toBe('0:30');
    expect(formatTimer(65)).toBe('1:05');
    expect(formatTimer(0)).toBe('0:00');
    expect(formatDurationLabel(30)).toBe('30s');
    expect(formatDurationLabel(60)).toBe('1 min');
    expect(formatDurationLabel(120)).toBe('2 min');
  });

  it('rechaza duraciones no permitidas', () => {
    expect(() =>
      createTimedSession(catalog, 'movies', 'popular', 45 as 30),
    ).toThrow();
  });
});
