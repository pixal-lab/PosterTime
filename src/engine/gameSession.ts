import {
  DEFAULT_INITIAL_LIVES,
  DEFAULT_SITE_URL,
  DEFAULT_TARGET_SCORE,
  TIMED_DURATIONS,
  type AttemptedSlotBounds,
  type GameConfig,
  type GameSessionState,
  type GameStatus,
  type TimedDurationSeconds,
  type TurnResolution,
} from '@/types/game';
import type { Difficulty, GameMode, MediaCard } from '@/types/media';
import { getDailyNumber, isValidDateIso } from './daily';
import { buildDailySeed, generateRandomSeed, shuffleDeck } from './deck';
import { formatFilterSummary, hasActiveFilters } from './filters';
import {
  findCorrectInsertIndex,
  insertCardAt,
  isPlacementValid,
} from './timeline';

/**
 * Inicia una nueva sesión de juego a partir de un catálogo estático pre-cargado:
 * - Baraja el catálogo con semilla determinista o aleatoria.
 * - Coloca 1 carta ancla revelada en la línea de tiempo.
 * - Prepara la primera carta misteriosa y la cola restante.
 */
export function createGameSession(
  catalog: readonly MediaCard[],
  config: GameConfig,
): GameSessionState {
  const maxLives = config.initialLives ?? DEFAULT_INITIAL_LIVES;
  const targetScore = config.targetScore ?? DEFAULT_TARGET_SCORE;

  if (maxLives < 1) {
    throw new Error('La cantidad inicial de vidas debe ser al menos 1.');
  }
  if (targetScore < 1) {
    throw new Error('El puntaje objetivo debe ser al menos 1.');
  }
  if (catalog.length < 2) {
    throw new Error(
      'El catálogo necesita al menos 2 cartas (1 carta ancla y 1 carta jugable).',
    );
  }

  const variant = config.variant ?? 'free';
  if (variant === 'daily' && !isValidDateIso(config.dailyDate ?? '')) {
    throw new Error('El Modo Diario requiere una fecha válida (YYYY-MM-DD).');
  }
  if (
    variant === 'timed' &&
    (!config.timeLimitSeconds ||
      !TIMED_DURATIONS.includes(config.timeLimitSeconds))
  ) {
    throw new Error(
      'El modo Contrarreloj requiere una duración válida (30, 60 o 120 segundos).',
    );
  }

  const isTimed = variant === 'timed';
  const timeLimitSeconds = isTimed ? (config.timeLimitSeconds ?? null) : null;
  const resolvedLives = isTimed ? Number.POSITIVE_INFINITY : maxLives;

  const resolvedSeed =
    config.seed !== undefined ? String(config.seed) : generateRandomSeed();
  const shuffled = shuffleDeck(catalog, resolvedSeed);

  const [anchorCard, firstMysteryCard, ...restDeck] = shuffled;

  return {
    status: 'playing',
    variant,
    dailyDate: variant === 'daily' ? (config.dailyDate ?? null) : null,
    timeLimitSeconds,
    timeRemainingSeconds: timeLimitSeconds,
    appliedFilters:
      config.appliedFilters && hasActiveFilters(config.appliedFilters)
        ? config.appliedFilters
        : null,
    mode: config.mode,
    difficulty: config.difficulty,
    seed: resolvedSeed,
    lives: resolvedLives,
    maxLives: resolvedLives,
    score: 0,
    targetScore,
    anchorCardId: anchorCard.id,
    timeline: [anchorCard],
    currentCard: firstMysteryCard,
    upcomingDeck: restDeck,
    history: [],
    turns: [],
    lastTurn: null,
  };
}

/**
 * Crea el reto diario: misma secuencia de cartas para todos los jugadores del mundo
 * en una fecha dada. Siempre usa el catálogo `popular` para que sea justo y reconocible.
 */
export function createDailySession(
  catalog: readonly MediaCard[],
  mode: GameMode,
  dateIso: string,
  overrides: Pick<GameConfig, 'initialLives' | 'targetScore'> = {},
): GameSessionState {
  return createGameSession(catalog, {
    ...overrides,
    mode,
    difficulty: 'popular',
    variant: 'daily',
    dailyDate: dateIso,
    seed: buildDailySeed(dateIso, mode),
  });
}

/**
 * Crea una partida en modo Contrarreloj: vidas infinitas y los puntos corresponden
 * a los pósteres posicionados correctamente antes de que el tiempo llegue a 0.
 */
export function createTimedSession(
  catalog: readonly MediaCard[],
  mode: GameMode,
  difficulty: Difficulty,
  timeLimitSeconds: TimedDurationSeconds,
  overrides: Pick<GameConfig, 'seed' | 'appliedFilters'> = {},
): GameSessionState {
  return createGameSession(catalog, {
    ...overrides,
    mode,
    difficulty,
    variant: 'timed',
    timeLimitSeconds,
  });
}

/**
 * Descuenta segundos al reloj en una partida Contrarreloj y la finaliza al llegar a 0.
 */
export function tickTimedSession(
  state: GameSessionState,
  elapsedSeconds = 1,
): GameSessionState {
  if (
    state.variant !== 'timed' ||
    state.status !== 'playing' ||
    state.timeRemainingSeconds === null
  ) {
    return state;
  }

  const remaining = Math.max(0, state.timeRemainingSeconds - elapsedSeconds);
  return {
    ...state,
    timeRemainingSeconds: remaining,
    status: remaining <= 0 ? 'finished' : 'playing',
  };
}

/** Formatea segundos restantes como `M:SS` (ej. `0:30`, `1:05`). */
export function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/** Etiqueta corta de duración para contrarreloj (`30s`, `1 min`, `2 min`). */
export function formatDurationLabel(seconds: number): string {
  return seconds >= 60 ? `${seconds / 60} min` : `${seconds}s`;
}

/**
 * Resuelve la jugada actual cuando el jugador suelta o pulsa la posición `attemptedIndex`.
 * - Si acierta (incluyendo empates de año): suma 1 punto e inserta en `attemptedIndex`.
 * - Si falla: en modo libre/diario descuenta 1 vida y reubica la carta en su posición real;
 *   en modo Contrarreloj no descuenta vidas ni agrega la carta a la línea de tiempo.
 */
export function placeCurrentCard(
  state: GameSessionState,
  attemptedIndex: number,
): GameSessionState {
  if (state.status !== 'playing' || !state.currentCard) {
    return state;
  }

  if (
    !Number.isInteger(attemptedIndex) ||
    attemptedIndex < 0 ||
    attemptedIndex > state.timeline.length
  ) {
    throw new RangeError(
      `Índice de inserción fuera de rango: ${attemptedIndex} (longitud actual: ${state.timeline.length}).`,
    );
  }

  const card = state.currentCard;
  const attemptedBounds: AttemptedSlotBounds = {
    leftYear:
      attemptedIndex > 0 ? state.timeline[attemptedIndex - 1].year : undefined,
    rightYear:
      attemptedIndex < state.timeline.length
        ? state.timeline[attemptedIndex].year
        : undefined,
  };

  const isCorrect = isPlacementValid(state.timeline, card, attemptedIndex);
  const correctIndex = isCorrect
    ? attemptedIndex
    : findCorrectInsertIndex(state.timeline, card, attemptedIndex);

  const isTimed = state.variant === 'timed';
  const nextTimeline =
    isTimed && !isCorrect
      ? state.timeline
      : insertCardAt(state.timeline, card, correctIndex);
  const nextScore = isCorrect ? state.score + 1 : state.score;
  const nextLives = isCorrect || isTimed ? state.lives : state.lives - 1;
  const nextHistory = [...state.history, isCorrect ? 'hit' : 'miss'] as const;

  const turnResolution: TurnResolution = {
    turnNumber: state.turns.length + 1,
    card,
    attemptedIndex,
    correctIndex,
    isCorrect,
    attemptedBounds,
  };

  let nextStatus: GameStatus = 'playing';
  let nextCard: MediaCard | null = null;
  let nextDeck = state.upcomingDeck;

  if (!isTimed && nextLives <= 0) {
    nextStatus = 'lost';
  } else if (!isTimed && nextScore >= state.targetScore) {
    nextStatus = 'won';
  } else if (state.upcomingDeck.length === 0) {
    nextStatus = isTimed ? 'finished' : 'won';
  } else {
    nextCard = state.upcomingDeck[0];
    nextDeck = state.upcomingDeck.slice(1);
  }

  return {
    ...state,
    status: nextStatus,
    lives: isTimed ? Number.POSITIVE_INFINITY : Math.max(0, nextLives),
    score: nextScore,
    timeline: nextTimeline,
    currentCard: nextCard,
    upcomingDeck: nextDeck,
    history: [...nextHistory],
    turns: [...state.turns, turnResolution],
    lastTurn: turnResolution,
  };
}

/**
 * Reemplaza silenciosamente la carta misteriosa actual si su URL de póster falla al cargar,
 * sin penalizar vidas ni alterar el puntaje.
 */
export function discardBrokenCurrentCard(
  state: GameSessionState,
): GameSessionState {
  if (state.status !== 'playing' || !state.currentCard) {
    return state;
  }

  if (state.upcomingDeck.length === 0) {
    return {
      ...state,
      status: state.variant === 'timed' ? 'finished' : 'won',
      currentCard: null,
    };
  }

  const [replacement, ...restDeck] = state.upcomingDeck;
  return {
    ...state,
    currentCard: replacement,
    upcomingDeck: restDeck,
  };
}

/**
 * Calcula la mayor racha de aciertos consecutivos dentro de una partida.
 */
export function computeBestStreak(
  history: readonly ('hit' | 'miss')[],
): number {
  let current = 0;
  let best = 0;
  for (const outcome of history) {
    if (outcome === 'hit') {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 0;
    }
  }
  return best;
}

/**
 * Genera el texto libre de spoilers para compartir resultados en chats o redes sociales.
 */
export function formatShareResult(
  state: GameSessionState,
  siteUrl = DEFAULT_SITE_URL,
): string {
  const isTimed = state.variant === 'timed';
  const isVictory = state.status === 'won';
  const isPerfect =
    isVictory && state.lives === state.maxLives && !state.history.includes('miss');

  const headline = isTimed
    ? '⏱️ PosterTime · Contrarreloj'
    : isPerfect
      ? '🏆 PosterTime · ¡Partida Perfecta!'
      : isVictory
        ? '🏆 PosterTime · ¡Línea Completada!'
        : '🎞️ PosterTime · Reto Cronológico';

  const modeLabel =
    state.mode === 'movies' ? '🎬 Películas' : '📺 Series de Anime';
  const difficultyLabel =
    state.difficulty === 'popular' ? 'Populares' : 'Todo';

  const hearts = isTimed
    ? '∞ vidas'
    : '❤️'.repeat(state.lives) +
      '🖤'.repeat(Math.max(0, state.maxLives - state.lives));

  const bestStreak = computeBestStreak(state.history);
  const years = state.timeline.map((c) => c.year);
  const minYear = Math.min(...years);
  const maxYear = Math.max(...years);
  const yearSpan =
    years.length > 0
      ? minYear === maxYear
        ? `${minYear}`
        : `${minYear}–${maxYear}`
      : '';

  // Agrupar bloques de 5 turnos para lectura limpia en WhatsApp, Discord y X
  const symbols = state.history.map((outcome) =>
    outcome === 'hit' ? '🟩' : '🟥',
  );
  const groupedChunks: string[] = [];
  for (let i = 0; i < symbols.length; i += 5) {
    groupedChunks.push(symbols.slice(i, i + 5).join(''));
  }
  const track = groupedChunks.join(' ');

  const cta =
    isVictory || isTimed
      ? '¿Cuánto sabes de estrenos? Juega aquí:'
      : '¿Puedes superar mi marca? Juega aquí:';

  const scoreLine = isTimed
    ? `🎯 Aciertos: ${state.score}  ·  ${hearts}`
    : `🎯 Aciertos: ${state.score}/${state.targetScore}  ·  ${hearts}`;

  const statsLines = [
    scoreLine,
    yearSpan
      ? `🔥 Mejor racha: ${bestStreak}  ·  📅 ${yearSpan}`
      : `🔥 Mejor racha: ${bestStreak}`,
  ].join('\n');

  const subtitle =
    isTimed && state.timeLimitSeconds !== null
      ? `${modeLabel} (${difficultyLabel}) · ${formatDurationLabel(state.timeLimitSeconds)}`
      : state.variant === 'daily' && state.dailyDate
        ? `📅 Diario #${getDailyNumber(state.dailyDate)} · ${modeLabel}`
        : `${modeLabel} (${difficultyLabel})`;

  const filterLine =
    state.appliedFilters && hasActiveFilters(state.appliedFilters)
      ? `🏷️ ${formatFilterSummary(state.mode, state.appliedFilters)}`
      : '';

  return [
    `${headline}\n${subtitle}`,
    filterLine,
    statsLines,
    track,
    `${cta}\n${siteUrl}`,
  ]
    .filter((block) => block.trim().length > 0)
    .join('\n\n');
}
