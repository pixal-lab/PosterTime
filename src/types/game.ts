import type { Difficulty, GameMode, MediaCard } from './media';

export const DEFAULT_INITIAL_LIVES = 3;
export const DEFAULT_TARGET_SCORE = 10;
export const DEFAULT_SITE_URL = 'http://postertime.pahumada.cl/';

export type TurnOutcome = 'hit' | 'miss';

export type GameStatus = 'playing' | 'won' | 'lost';

/** `free`: partida libre con semilla aleatoria. `daily`: reto diario con semilla por fecha. */
export type GameVariant = 'free' | 'daily';

export interface GameConfig {
  mode: GameMode;
  difficulty: Difficulty;
  initialLives?: number;
  targetScore?: number;
  seed?: string | number;
  variant?: GameVariant;
  /** Obligatoria cuando `variant === 'daily'` (formato `YYYY-MM-DD`). */
  dailyDate?: string;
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
