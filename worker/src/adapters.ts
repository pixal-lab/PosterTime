import type {
  ConnectionHub,
  InternalRoomState,
  RoomStore,
  TimerKind,
  TimerScheduler,
} from '@/multiplayer/core';
import type { ServerMessage } from '@/multiplayer/protocol';
import type { CfDurableObjectStorage, CfWebSocket } from './cfTypes';

const ROOM_STATE_KEY = 'room_state';
const TIMERS_KEY = 'timers';

type TimerMap = Partial<Record<TimerKind, number>>;

export class DurableObjectRoomStore implements RoomStore {
  constructor(private readonly storage: CfDurableObjectStorage) {}

  async load(_roomCode: string): Promise<InternalRoomState | null> {
    const stored = await this.storage.get<InternalRoomState>(ROOM_STATE_KEY);
    return stored ?? null;
  }

  async save(state: InternalRoomState): Promise<void> {
    await this.storage.put(ROOM_STATE_KEY, state);
  }

  async delete(_roomCode: string): Promise<void> {
    await this.storage.delete(ROOM_STATE_KEY);
  }
}

/**
 * Multiplexa varios temporizadores lógicos (`turn_timeout`, `steal_window_end`,
 * `room_gc`) sobre el único Alarm nativo de un Durable Object.
 */
export class DurableObjectTimerScheduler implements TimerScheduler {
  constructor(private readonly storage: CfDurableObjectStorage) {}

  async schedule(kind: TimerKind, atMs: number): Promise<void> {
    const timers = await this.readTimers();
    timers[kind] = atMs;
    await this.writeTimersAndSyncAlarm(timers);
  }

  async cancel(kind: TimerKind): Promise<void> {
    const timers = await this.readTimers();
    if (!(kind in timers)) return;
    delete timers[kind];
    await this.writeTimersAndSyncAlarm(timers);
  }

  async cancelAll(): Promise<void> {
    await this.storage.delete(TIMERS_KEY);
    await this.storage.deleteAlarm();
  }

  /**
   * Extrae los temporizadores vencidos (`<= now`) y reprograma el Alarm
   * al siguiente temporizador más cercano si quedan pendientes.
   */
  async popDueTimers(now: number): Promise<TimerKind[]> {
    const timers = await this.readTimers();
    const due: TimerKind[] = [];
    const remaining: TimerMap = {};

    for (const [kind, atMs] of Object.entries(timers) as Array<
      [TimerKind, number | undefined]
    >) {
      if (typeof atMs !== 'number') continue;
      if (atMs <= now) {
        due.push(kind);
      } else {
        remaining[kind] = atMs;
      }
    }

    await this.writeTimersAndSyncAlarm(remaining);
    return due;
  }

  private async readTimers(): Promise<TimerMap> {
    return (await this.storage.get<TimerMap>(TIMERS_KEY)) ?? {};
  }

  private async writeTimersAndSyncAlarm(timers: TimerMap): Promise<void> {
    const values = Object.values(timers).filter(
      (v): v is number => typeof v === 'number' && Number.isFinite(v),
    );

    if (values.length === 0) {
      await this.storage.delete(TIMERS_KEY);
      await this.storage.deleteAlarm();
      return;
    }

    await this.storage.put(TIMERS_KEY, timers);
    const earliest = Math.min(...values);
    await this.storage.setAlarm(earliest);
  }
}

export class DurableObjectConnectionHub implements ConnectionHub {
  private readonly sockets = new Map<string, CfWebSocket>();

  register(connectionId: string, ws: CfWebSocket): void {
    this.sockets.set(connectionId, ws);
  }

  unregister(connectionId: string): void {
    this.sockets.delete(connectionId);
  }

  sendTo(connectionId: string, message: ServerMessage): void {
    const ws = this.sockets.get(connectionId);
    if (!ws) return;
    try {
      ws.send(JSON.stringify(message));
    } catch {
      this.sockets.delete(connectionId);
    }
  }

  broadcast(message: ServerMessage): void {
    const encoded = JSON.stringify(message);
    for (const [id, ws] of this.sockets.entries()) {
      try {
        ws.send(encoded);
      } catch {
        this.sockets.delete(id);
      }
    }
  }

  close(connectionId: string, code = 1000, reason = ''): void {
    const ws = this.sockets.get(connectionId);
    this.sockets.delete(connectionId);
    if (!ws) return;
    try {
      ws.close(code, reason);
    } catch {
      // El socket ya podía estar cerrado.
    }
  }

  getConnectedIds(): string[] {
    return [...this.sockets.keys()];
  }
}
