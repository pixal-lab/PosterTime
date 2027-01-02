import { filterCatalog, type GameFilters } from '../../engine/filters';
import type { Difficulty, GameMode, MediaCard } from '../../types/media';
import type { ServerMessage } from '../protocol/messages';
import type {
  CatalogProvider,
  Clock,
  ConnectionHub,
  RoomStore,
  TimerKind,
  TimerScheduler,
} from './ports';
import type { InternalRoomState } from './types';

export class FakeClock implements Clock {
  private currentMs: number;

  constructor(initialMs = 1_700_000_000_000) {
    this.currentMs = initialMs;
  }

  now(): number {
    return this.currentMs;
  }

  advance(ms: number): void {
    this.currentMs += ms;
  }
}

export class InMemoryRoomStore implements RoomStore {
  private readonly rooms = new Map<string, InternalRoomState>();

  async load(roomCode: string): Promise<InternalRoomState | null> {
    const found = this.rooms.get(roomCode.toUpperCase());
    return found ? structuredClone(found) : null;
  }

  async save(state: InternalRoomState): Promise<void> {
    this.rooms.set(state.roomCode.toUpperCase(), structuredClone(state));
  }

  async delete(roomCode: string): Promise<void> {
    this.rooms.delete(roomCode.toUpperCase());
  }

  has(roomCode: string): boolean {
    return this.rooms.has(roomCode.toUpperCase());
  }
}

export class InMemoryTimerScheduler implements TimerScheduler {
  readonly scheduled = new Map<TimerKind, number>();

  async schedule(kind: TimerKind, atMs: number): Promise<void> {
    this.scheduled.set(kind, atMs);
  }

  async cancel(kind: TimerKind): Promise<void> {
    this.scheduled.delete(kind);
  }

  async cancelAll(): Promise<void> {
    this.scheduled.clear();
  }
}

export class InMemoryConnectionHub implements ConnectionHub {
  readonly sent: Array<{ connectionId: string; message: ServerMessage }> = [];
  readonly closed: Array<{ connectionId: string; code?: number; reason?: string }> = [];
  private readonly activeIds = new Set<string>();

  connect(connectionId: string): void {
    this.activeIds.add(connectionId);
  }

  disconnect(connectionId: string): void {
    this.activeIds.delete(connectionId);
  }

  sendTo(connectionId: string, message: ServerMessage): void {
    this.sent.push({ connectionId, message });
  }

  broadcast(message: ServerMessage): void {
    for (const id of this.activeIds) {
      this.sent.push({ connectionId: id, message });
    }
  }

  close(connectionId: string, code?: number, reason?: string): void {
    this.activeIds.delete(connectionId);
    this.closed.push({ connectionId, code, reason });
  }

  getConnectedIds(): string[] {
    return [...this.activeIds];
  }

  messagesFor(connectionId: string): ServerMessage[] {
    return this.sent
      .filter((entry) => entry.connectionId === connectionId)
      .map((entry) => entry.message);
  }

  lastMessageOfType<T extends ServerMessage['type']>(
    type: T,
    connectionId?: string,
  ): Extract<ServerMessage, { type: T }> | undefined {
    for (let i = this.sent.length - 1; i >= 0; i -= 1) {
      const entry = this.sent[i];
      if (
        entry.message.type === type &&
        (!connectionId || entry.connectionId === connectionId)
      ) {
        return entry.message as Extract<ServerMessage, { type: T }>;
      }
    }
    return undefined;
  }

  clearMessages(): void {
    this.sent.length = 0;
  }
}

export class StaticCatalogProvider implements CatalogProvider {
  constructor(private readonly cards: readonly MediaCard[]) {}

  getCatalog(
    category: GameMode,
    _difficulty: Difficulty,
    filters: GameFilters | null,
  ): MediaCard[] {
    if (!filters) return [...this.cards];
    return filterCatalog(this.cards, category, filters);
  }
}
