import {
  DEFAULT_INITIAL_LIVES,
  DEFAULT_SITE_URL,
  DEFAULT_TARGET_SCORE,
  type GameConfig,
  type GameSessionState,
  type GameStatus,
} from '@/types/game';
import type { MediaCard } from '@/types/media';
import { generateRandomSeed, shuffleDeck } from './deck';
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

  const resolvedSeed =
    config.seed !== undefined ? String(config.seed) : generateRandomSeed();
  const shuffled = shuffleDeck(catalog, resolvedSeed);

  const [anchorCard, firstMysteryCard, ...restDeck] = shuffled;

  return {
    status: 'playing',
    mode: config.mode,
    difficulty: config.difficulty,
    seed: resolvedSeed,
    lives: maxLives,
    maxLives,
    score: 0,
    targetScore,
    timeline: [anchorCard],
    currentCard: firstMysteryCard,
    upcomingDeck: restDeck,
    history: [],
    lastTurn: null,
  };
}

/**
 * Resuelve la jugada actual cuando el jugador suelta o pulsa la posición `attemptedIndex`.
 * - Si acierta (incluyendo empates de año): suma 1 punto e inserta en `attemptedIndex`.
 * - Si falla: descuenta 1 vida y reubica automáticamente la carta en su posición cronológica real.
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
  const isCorrect = isPlacementValid(state.timeline, card, attemptedIndex);
  const correctIndex = isCorrect
    ? attemptedIndex
    : findCorrectInsertIndex(state.timeline, card, attemptedIndex);

  const nextTimeline = insertCardAt(state.timeline, card, correctIndex);
  const nextScore = isCorrect ? state.score + 1 : state.score;
  const nextLives = isCorrect ? state.lives : state.lives - 1;
  const nextHistory = [...state.history, isCorrect ? 'hit' : 'miss'] as const;

  let nextStatus: GameStatus = 'playing';
  let nextCard: MediaCard | null = null;
  let nextDeck = state.upcomingDeck;

  if (nextLives <= 0) {
    nextStatus = 'lost';
  } else if (nextScore >= state.targetScore) {
    nextStatus = 'won';
  } else if (state.upcomingDeck.length === 0) {
    nextStatus = 'won';
  } else {
    nextCard = state.upcomingDeck[0];
    nextDeck = state.upcomingDeck.slice(1);
  }

  return {
    ...state,
    status: nextStatus,
    lives: Math.max(0, nextLives),
    score: nextScore,
    timeline: nextTimeline,
    currentCard: nextCard,
    upcomingDeck: nextDeck,
    history: [...nextHistory],
    lastTurn: {
      card,
      attemptedIndex,
      correctIndex,
      isCorrect,
    },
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
      status: 'won',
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
 * Genera el texto libre de spoilers para compartir resultados en chats o redes sociales.
 */
export function formatShareResult(
  state: GameSessionState,
  siteUrl = DEFAULT_SITE_URL,
): string {
  const modeLabel =
    state.mode === 'movies' ? '🎬 Películas' : '📺 Anime TV';
  const difficultyLabel =
    state.difficulty === 'popular' ? 'Populares' : 'Todo';

  const hearts =
    '❤️'.repeat(state.lives) +
    '🖤'.repeat(Math.max(0, state.maxLives - state.lives));

  const track = state.history
    .map((outcome) => (outcome === 'hit' ? '🟩' : '🟥'))
    .join('');

  return [
    `PosterTime ${modeLabel} (${difficultyLabel})`,
    `Puntaje: ${state.score}/${state.targetScore} | ${hearts}`,
    track,
    siteUrl,
  ]
    .filter((line) => line.length > 0)
    .join('\n');
}
