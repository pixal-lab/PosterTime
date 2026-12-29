import { describe, expect, it } from 'vitest';
import {
  addDaysIso,
  DAILY_EPOCH,
  diffDaysIso,
  formatCountdown,
  getDailyNumber,
  isValidDateIso,
  msUntilNextLocalDay,
  toLocalDateIso,
} from '../daily';
import {
  createDailySession,
  formatShareResult,
  placeCurrentCard,
} from '../gameSession';
import type { MediaCard } from '@/types/media';

const catalog: MediaCard[] = Array.from({ length: 40 }, (_, i) => ({
  id: `c-${i}`,
  title: `Carta ${i}`,
  originalTitle: `Card ${i}`,
  year: 1960 + i,
  posterUrl: `https://img.test/${i}.jpg`,
  genres: [],
  externalUrl: `https://ext.test/${i}`,
}));

describe('utilidades de fecha del Modo Diario', () => {
  it('valida fechas ISO reales', () => {
    expect(isValidDateIso('2026-12-29')).toBe(true);
    expect(isValidDateIso('2026-02-30')).toBe(false);
    expect(isValidDateIso('29-12-2026')).toBe(false);
  });

  it('suma días cruzando meses, años y bisiestos', () => {
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysIso('2028-03-01', -1)).toBe('2028-02-29');
    expect(diffDaysIso('2026-12-29', '2027-01-03')).toBe(5);
  });

  it('numera el reto desde la fecha de lanzamiento', () => {
    expect(getDailyNumber(DAILY_EPOCH)).toBe(1);
    expect(getDailyNumber(addDaysIso(DAILY_EPOCH, 9))).toBe(10);
  });

  it('usa la fecha local del jugador y calcula la cuenta regresiva', () => {
    const lateNight = new Date(2026, 11, 29, 23, 30, 0);
    expect(toLocalDateIso(lateNight)).toBe('2026-12-29');
    expect(msUntilNextLocalDay(lateNight)).toBe(30 * 60_000);
    expect(formatCountdown(30 * 60_000)).toBe('30m');
    expect(formatCountdown((7 * 60 + 5) * 60_000)).toBe('7h 5m');
  });
});

describe('createDailySession', () => {
  it('genera la misma secuencia para la misma fecha y modo', () => {
    const a = createDailySession(catalog, 'movies', '2026-12-29');
    const c = createDailySession(catalog, 'movies', '2026-12-29');

    expect(a.variant).toBe('daily');
    expect(a.dailyDate).toBe('2026-12-29');
    expect(a.difficulty).toBe('popular');
    expect(a.seed).toBe('2026-12-29:movies');
    expect(c.timeline[0].id).toBe(a.timeline[0].id);
    expect(c.currentCard?.id).toBe(a.currentCard?.id);
    expect(c.upcomingDeck.map((x) => x.id)).toEqual(
      a.upcomingDeck.map((x) => x.id),
    );
  });

  it('cambia la secuencia entre días y entre modos', () => {
    const today = createDailySession(catalog, 'movies', '2026-12-29');
    const tomorrow = createDailySession(catalog, 'movies', '2026-12-30');
    const anime = createDailySession(catalog, 'anime', '2026-12-29');
    const order = (s: typeof today) =>
      [s.timeline[0], s.currentCard, ...s.upcomingDeck].map((x) => x?.id);

    expect(order(tomorrow)).not.toEqual(order(today));
    expect(order(anime)).not.toEqual(order(today));
  });

  it('rechaza fechas inválidas', () => {
    expect(() => createDailySession(catalog, 'movies', 'hoy')).toThrow();
  });

  it('incluye el número del reto en el texto para compartir', () => {
    let s = createDailySession(catalog, 'anime', '2026-12-31', {
      targetScore: 1,
    });
    const idx = s.timeline[0].year < s.currentCard!.year ? 1 : 0;
    s = placeCurrentCard(s, idx);

    const text = formatShareResult(s);
    expect(text).toContain('Diario #3');
    expect(text).toContain('Series de Anime');
    expect(text).not.toContain('Populares');
  });
});
