import type { GameFilters } from '@/engine/filters';
import type { Difficulty, GameMode, MediaCard } from '@/types/media';
import type {
  GameOverPayload,
  MultiplayerModeId,
  RoomStandingEntry,
  ServerMessage,
} from '../protocol/messages';
import type { InternalRoomState } from './types';

export type TimerKind = 'turn_timeout' | 'steal_window_end' | 'room_gc';

export interface RoomStore {
  load(roomCode: string): Promise<InternalRoomState | null>;
  save(state: InternalRoomState): Promise<void>;
  delete(roomCode: string): Promise<void>;
}

export interface TimerScheduler {
  /** Programa o reemplaza el temporizador de tipo `kind` para ejecutarse en `atMs`. */
  schedule(kind: TimerKind, atMs: number): Promise<void>;
  cancel(kind: TimerKind): Promise<void>;
  cancelAll(): Promise<void>;
}

export interface ConnectionHub {
  sendTo(connectionId: string, message: ServerMessage): void;
  broadcast(message: ServerMessage): void;
  close(connectionId: string, code?: number, reason?: string): void;
  getConnectedIds(): string[];
}

export interface CatalogProvider {
  getCatalog(
    category: GameMode,
    difficulty: Difficulty,
    filters: GameFilters | null,
  ): Promise<MediaCard[]> | MediaCard[];
}

export interface MatchHistoryRecord {
  roomCode: string;
  modeId: MultiplayerModeId;
  category: GameMode;
  difficulty: Difficulty;
  seed: string;
  startedAt: number;
  finishedAt: number;
  reason: GameOverPayload['reason'];
  winnerIds: string[];
  standings: RoomStandingEntry[];
}

export interface MatchHistoryStore {
  saveMatch(record: MatchHistoryRecord): Promise<void>;
}

export interface Clock {
  now(): number;
}

export interface IdGenerator {
  nextId(prefix: string): string;
  nextToken(): string;
}

export class NoopMatchHistoryStore implements MatchHistoryStore {
  async saveMatch(_record: MatchHistoryRecord): Promise<void> {
    // No-op por defecto en V1.5 (listo para D1 / PostgreSQL a futuro).
  }
}

export const systemClock: Clock = {
  now: () => Date.now(),
};

export const defaultIdGenerator: IdGenerator = {
  nextId(prefix: string): string {
    const rand = Math.random().toString(36).slice(2, 10);
    return `${prefix}_${rand}`;
  },
  nextToken(): string {
    if (
      typeof crypto !== 'undefined' &&
      typeof crypto.randomUUID === 'function'
    ) {
      return crypto.randomUUID().replace(/-/g, '');
    }
    return (
      Math.random().toString(36).slice(2) +
      Math.random().toString(36).slice(2) +
      Date.now().toString(36)
    );
  },
};
