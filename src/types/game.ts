import type { GameFilters } from '@/engine/filters';
import type { Difficulty, GameMode, MediaCard } from './media';

export const DEFAULT_INITIAL_LIVES = 3;
export const DEFAULT_TARGET_SCORE = 10;
export const DEFAULT_SITE_URL = 'http://postertime.pahumada.cl/';

export type TurnOutcome = 'hit' | 'miss';

export type GameStatus = 'playing' | 'won' | 'lost' | 'finished';

/** `free`: partida libre. `daily`: reto diario. `timed`: contrarreloj con vidas infinitas. */
export type GameVariant = 'free' | 'daily' | 'timed';

export type TimedDurationSeconds = 30 | 60 | 120;

export const TIMED_DURATIONS: readonly TimedDurationSeconds[] = [30, 60, 120];

export interface GameConfig {
  mode: GameMode;
  difficulty: Difficulty;
  initialLives?: number;
  targetScore?: number;
  seed?: string | number;
  variant?: GameVariant;
  /** Obligatoria cuando `variant === 'daily'` (formato `YYYY-MM-DD`). */
  dailyDate?: string;
  /** Duración en segundos cuando `variant === 'timed'` (30, 60 o 120). */
  timeLimitSeconds?: TimedDurationSeconds;
  /** Filtros temáticos aplicados a esta partida (si los hubo). */
  appliedFilters?: GameFilters | null;
}

export interface DailyStats {
  played: number;
  wins: number;
  currentStreak: number;
  maxStreak: number;
  lastPlayedDate: string | null;
  totalHits: number;
  totalTurns: number;
}

export interface AttemptedSlotBounds {
  leftYear?: number;
  rightYear?: number;
}

export interface TurnResolution {
  turnNumber: number;
  card: MediaCard;
  attemptedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  attemptedBounds: AttemptedSlotBounds;
}

export interface GameSessionState {
  status: GameStatus;
  variant: GameVariant;
  dailyDate: string | null;
  timeLimitSeconds: number | null;
  timeRemainingSeconds: number | null;
  appliedFilters: GameFilters | null;
  mode: GameMode;
  difficulty: Difficulty;
  seed: string;
  lives: number;
  maxLives: number;
  score: number;
  targetScore: number;
  anchorCardId: string;
  timeline: MediaCard[];
  currentCard: MediaCard | null;
  upcomingDeck: MediaCard[];
  history: TurnOutcome[];
  turns: TurnResolution[];
  lastTurn: TurnResolution | null;
}
