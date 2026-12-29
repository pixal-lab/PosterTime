import { describe, expect, it } from 'vitest';
import type { MediaCard } from '@/types/media';
import {
  computeBestStreak,
  createGameSession,
  discardBrokenCurrentCard,
  formatShareResult,
  placeCurrentCard,
} from '../gameSession';

function buildCatalog(years: number[]): MediaCard[] {
  return years.map((year, idx) => ({
    id: `tmdb-${idx + 1}`,
    title: `Secreto Película ${idx + 1}`,
    originalTitle: `Secret Movie ${idx + 1}`,
    year,
    posterUrl: `https://image.tmdb.org/t/p/w500/${idx + 1}.jpg`,
    genres: ['Acción'],
    externalUrl: `https://www.themoviedb.org/movie/${idx + 1}`,
  }));
}

describe('Máquina de estados de partida (gameSession)', () => {
  const sampleCatalog = buildCatalog([
    1975, 1980, 1984, 1989, 1993, 1997, 1999, 2001, 2004, 2008, 2012, 2016,
    2019, 2023,
  ]);

  it('valida parámetros mínimos al crear una sesión', () => {
    expect(() =>
      createGameSession([sampleCatalog[0]], {
        mode: 'movies',
        difficulty: 'popular',
      }),
    ).toThrow(/al menos 2 cartas/);

    expect(() =>
      createGameSession(sampleCatalog, {
        mode: 'movies',
        difficulty: 'popular',
        initialLives: 0,
      }),
    ).toThrow(/vidas/);

    expect(() =>
      createGameSession(sampleCatalog, {
        mode: 'movies',
        difficulty: 'popular',
        targetScore: 0,
      }),
    ).toThrow(/objetivo/);
  });

  it('inicializa con 1 carta ancla, 3 vidas, puntaje 0 y determinismo por semilla', () => {
    const s1 = createGameSession(sampleCatalog, {
      mode: 'movies',
      difficulty: 'popular',
      seed: 'partida-demo',
    });
    const s2 = createGameSession(sampleCatalog, {
      mode: 'movies',
      difficulty: 'popular',
      seed: 'partida-demo',
    });

    expect(s1.status).toBe('playing');
    expect(s1.lives).toBe(3);
    expect(s1.targetScore).toBe(10);
    expect(s1.timeline).toHaveLength(1);
    expect(s1.currentCard).not.toBeNull();
    expect(s1.timeline[0].id).toBe(s2.timeline[0].id);
    expect(s1.currentCard?.id).toBe(s2.currentCard?.id);
  });

  it('procesa aciertos y fallos reubicando cartas erróneas y terminando en victoria al alcanzar la meta', () => {
    let state = createGameSession(sampleCatalog, {
      mode: 'movies',
      difficulty: 'popular',
      initialLives: 3,
      targetScore: 3,
      seed: 'test-victoria',
    });

    // Forzar un fallo en el primer turno colocando en el extremo equivocado
    const firstCard = state.currentCard!;
    const anchorYear = state.timeline[0].year;
    const wrongIndex = firstCard.year < anchorYear ? 1 : 0;

    state = placeCurrentCard(state, wrongIndex);
    expect(state.lastTurn?.isCorrect).toBe(false);
    expect(state.lastTurn?.turnNumber).toBe(1);
    expect(
      wrongIndex === 0
        ? state.lastTurn?.attemptedBounds.rightYear
        : state.lastTurn?.attemptedBounds.leftYear,
    ).toBe(anchorYear);
    expect(state.lives).toBe(2);
    expect(state.score).toBe(0);
    expect(state.history).toEqual(['miss']);
    // La línea de tiempo debe seguir estrictamente ordenada tras reubicar
    expect(state.timeline[0].year).toBeLessThanOrEqual(state.timeline[1].year);

    // Acertar los siguientes 3 turnos para ganar
    for (let turn = 0; turn < 3; turn++) {
      const card = state.currentCard!;
      const validIdx = state.timeline.findIndex((c) => c.year >= card.year);
      const insertIdx = validIdx === -1 ? state.timeline.length : validIdx;
      state = placeCurrentCard(state, insertIdx);
    }

    expect(state.status).toBe('won');
    expect(state.score).toBe(3);
    expect(state.lives).toBe(2);
    expect(state.currentCard).toBeNull();
    expect(state.history).toEqual(['miss', 'hit', 'hit', 'hit']);

    // Verificar que toda la línea final quedó ordenada cronológicamente
    for (let i = 1; i < state.timeline.length; i++) {
      expect(state.timeline[i - 1].year).toBeLessThanOrEqual(
        state.timeline[i].year,
      );
    }
  });

  it('termina en derrota (lost) al perder las 3 vidas', () => {
    let state = createGameSession(sampleCatalog, {
      mode: 'anime',
      difficulty: 'all',
      initialLives: 2,
      targetScore: 10,
      seed: 'test-derrota',
    });

    for (let miss = 0; miss < 2; miss++) {
      const card = state.currentCard!;
      // Si es menor que el primero, intentar al final; si no, intentar al inicio (cuando sea mayor que el primero)
      const badIdx =
        card.year < state.timeline[0].year ? state.timeline.length : 0;
      state = placeCurrentCard(state, badIdx);
    }

    expect(state.status).toBe('lost');
    expect(state.lives).toBe(0);
    expect(state.currentCard).toBeNull();
    // Llamadas adicionales una vez terminada la partida no mutan el estado
    expect(placeCurrentCard(state, 0)).toBe(state);
  });

  it('lanza RangeError si se intenta insertar en un índice inválido durante la partida', () => {
    const state = createGameSession(sampleCatalog, {
      mode: 'movies',
      difficulty: 'popular',
      seed: 'rango',
    });
    expect(() => placeCurrentCard(state, 5)).toThrow(RangeError);
  });

  it('descarta silenciosamente una carta con póster roto sin restar vidas', () => {
    const state = createGameSession(sampleCatalog, {
      mode: 'movies',
      difficulty: 'popular',
      seed: 'broken-poster',
    });
    const brokenId = state.currentCard?.id;
    const expectedNextId = state.upcomingDeck[0].id;

    const recovered = discardBrokenCurrentCard(state);
    expect(recovered.currentCard?.id).not.toBe(brokenId);
    expect(recovered.currentCard?.id).toBe(expectedNextId);
    expect(recovered.lives).toBe(state.lives);
    expect(recovered.score).toBe(state.score);
  });

  it('calcula la mejor racha y genera un mensaje estructurado por bloques sin spoilers', () => {
    expect(
      computeBestStreak(['hit', 'hit', 'miss', 'hit', 'hit', 'hit', 'miss']),
    ).toBe(3);

    let state = createGameSession(sampleCatalog, {
      mode: 'movies',
      difficulty: 'popular',
      initialLives: 3,
      targetScore: 6,
      seed: 'share-test',
    });

    // 1 fallo + 6 aciertos (7 turnos -> se agrupan en 5 + 2 bloques)
    const c1 = state.currentCard!;
    state = placeCurrentCard(
      state,
      c1.year < state.timeline[0].year ? 1 : 0,
    );

    for (let i = 0; i < 6; i++) {
      const c = state.currentCard!;
      const idx = state.timeline.findIndex((item) => item.year >= c.year);
      state = placeCurrentCard(state, idx === -1 ? state.timeline.length : idx);
    }

    const shareText = formatShareResult(state);
    expect(shareText).toContain('🏆 PosterTime · ¡Línea Completada!');
    expect(shareText).toContain('🎬 Películas (Populares)');
    expect(shareText).toContain('🎯 Aciertos: 6/6');
    expect(shareText).toContain('❤️❤️🖤');
    expect(shareText).toContain('🔥 Mejor racha: 6');
    expect(shareText).toContain('📅');
    expect(shareText).toContain('🟥🟩🟩🟩🟩 🟩🟩');
    expect(shareText).toContain('http://postertime.pahumada.cl/');
    expect(shareText).not.toContain('Secreto Película');
  });
});
