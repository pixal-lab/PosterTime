import type { Difficulty, GameMode, MediaCard } from './media';

export const DEFAULT_INITIAL_LIVES = 3;
export const DEFAULT_TARGET_SCORE = 10;
export const DEFAULT_SITE_URL = 'http://postertime.pahumada.cl/';

export type TurnOutcome = 'hit' | 'miss';

export type GameStatus = 'playing' | 'won' | 'lost';

export interface GameConfig {
  mode: GameMode;
  difficulty: Difficulty;
  initialLives?: number;
  targetScore?: number;
  seed?: string | number;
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
