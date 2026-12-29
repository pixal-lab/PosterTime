import { describe, expect, it } from 'vitest';
import {
  createDailySession,
  createGameSession,
  createTimedSession,
} from '@/engine/gameSession';
import {
  buildBugReportUrl,
  GITHUB_ISSUES_NEW_URL,
} from '../bugReport';
import type { MediaCard } from '@/types/media';

const catalog: MediaCard[] = [
  {
    id: 'c-1',
    title: 'Uno',
    originalTitle: 'One',
    year: 1990,
    posterUrl: 'https://img.test/1.jpg',
    genres: [],
    externalUrl: 'https://ext.test/1',
  },
  {
    id: 'c-2',
    title: 'Dos',
    originalTitle: 'Two',
    year: 2010,
    posterUrl: 'https://img.test/2.jpg',
    genres: [],
    externalUrl: 'https://ext.test/2',
  },
];

describe('buildBugReportUrl', () => {
  it('genera un enlace limpio sin seed ni datos de partida cuando no hay sesión', () => {
    const url = new URL(buildBugReportUrl());
    expect(`${url.origin}${url.pathname}`).toBe(GITHUB_ISSUES_NEW_URL);
    expect(url.searchParams.get('labels')).toBe('bug');
    const body = url.searchParams.get('body') ?? '';
    expect(body).not.toContain('Seed');
    expect(body).not.toContain('Datos de la partida');
  });

  it('incluye seed y datos de la partida cuando se pasa una sesión libre', () => {
    const session = createGameSession(catalog, {
      mode: 'movies',
      difficulty: 'popular',
      seed: 'mi-seed-123',
    });
    const body =
      new URL(buildBugReportUrl(session)).searchParams.get('body') ?? '';
    expect(body).toContain('mi-seed-123');
    expect(body).toContain('Libre');
    expect(body).toContain('Películas');
    expect(body).toContain('Populares');
  });

  it('incluye datos extra para partidas diarias y contrarreloj', () => {
    const daily = createDailySession(catalog, 'anime', '2026-12-30');
    const dailyBody =
      new URL(buildBugReportUrl(daily)).searchParams.get('body') ?? '';
    expect(dailyBody).toContain('2026-12-30:anime');
    expect(dailyBody).toContain('#2 (2026-12-30)');

    const timed = createTimedSession(catalog, 'movies', 'all', 60, {
      seed: 'timed-seed',
    });
    const timedBody =
      new URL(buildBugReportUrl(timed)).searchParams.get('body') ?? '';
    expect(timedBody).toContain('timed-seed');
    expect(timedBody).toContain('Contrarreloj');
    expect(timedBody).toContain('60s');
  });
});
