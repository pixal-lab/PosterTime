import { describe, expect, it } from 'vitest';
import {
  DurableObjectRoomStore,
  DurableObjectTimerScheduler,
} from '../adapters';
import { BundledCatalogProvider } from '../catalogProvider';
import type { CfDurableObjectStorage } from '../cfTypes';
import {
  buildCorsHeaders,
  generateRoomCode,
  isOriginAllowed,
  parseAllowedOrigins,
} from '../httpHelpers';

function createFakeStorage(): CfDurableObjectStorage & {
  alarm: number | null;
} {
  const data = new Map<string, unknown>();
  const storage = {
    alarm: null as number | null,
    async get<T>(key: string): Promise<T | undefined> {
      const value = data.get(key);
      return value === undefined ? undefined : (structuredClone(value) as T);
    },
    async put<T>(key: string, value: T): Promise<void> {
      data.set(key, structuredClone(value));
    },
    async delete(key: string): Promise<boolean> {
      return data.delete(key);
    },
    async setAlarm(scheduledTime: number | Date): Promise<void> {
      storage.alarm =
        scheduledTime instanceof Date ? scheduledTime.getTime() : scheduledTime;
    },
    async deleteAlarm(): Promise<void> {
      storage.alarm = null;
    },
    async getAlarm(): Promise<number | null> {
      return storage.alarm;
    },
  };
  return storage;
}

describe('worker Durable Object adapters', () => {
  it('multiplexes multiple logical timers onto the single DO Alarm', async () => {
    const storage = createFakeStorage();
    const scheduler = new DurableObjectTimerScheduler(storage);

    await scheduler.schedule('room_gc', 5000);
    expect(storage.alarm).toBe(5000);

    await scheduler.schedule('turn_timeout', 2000);
    expect(storage.alarm).toBe(2000);

    await scheduler.schedule('steal_window_end', 1500);
    expect(storage.alarm).toBe(1500);

    // Popping at 2000 fires both steal_window_end and turn_timeout, keeps room_gc
    const due = await scheduler.popDueTimers(2000);
    expect(due.sort()).toEqual(['steal_window_end', 'turn_timeout']);
    expect(storage.alarm).toBe(5000);

    // Cancelling the last timer clears the DO Alarm
    await scheduler.cancel('room_gc');
    expect(storage.alarm).toBeNull();
  });

  it('persists and deletes room state via DurableObjectRoomStore', async () => {
    const storage = createFakeStorage();
    const store = new DurableObjectRoomStore(storage);

    expect(await store.load('ABCD')).toBeNull();

    const fakeState = {
      roomCode: 'ABCD',
      phase: 'lobby' as const,
      config: {
        modeId: 'party' as const,
        category: 'movies' as const,
        difficulty: 'popular' as const,
        filters: null,
        targetScore: 10,
        turnTimerSeconds: 30,
        stealEnabled: true,
        stealWindowSeconds: 7,
        initialTokens: 3,
      },
      hostId: 'p1',
      seq: 1,
      players: [],
      spectators: [],
      party: null,
      winnerIds: [],
      startedAt: null,
      finishedAt: null,
      createdAt: 100,
      updatedAt: 100,
      lastActivityAt: 100,
    };

    await store.save(fakeState);
    const loaded = await store.load('ABCD');
    expect(loaded?.roomCode).toBe('ABCD');
    expect(loaded?.hostId).toBe('p1');

    await store.delete('ABCD');
    expect(await store.load('ABCD')).toBeNull();
  });

  it('generates readable room codes and enforces allowed origins', () => {
    const code = generateRoomCode(4);
    expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/);

    const allowed = parseAllowedOrigins(
      'https://postertime.pahumada.cl, http://localhost:5173/',
    );
    expect(isOriginAllowed('https://postertime.pahumada.cl', allowed)).toBe(true);
    expect(isOriginAllowed('http://localhost:5173', allowed)).toBe(true);
    expect(isOriginAllowed('https://evil.example', allowed)).toBe(false);
    expect(isOriginAllowed(null, allowed)).toBe(true);

    const cors = buildCorsHeaders('https://postertime.pahumada.cl', allowed);
    expect(cors['Access-Control-Allow-Origin']).toBe(
      'https://postertime.pahumada.cl',
    );
  });

  it('loads and filters bundled catalogs from data/', () => {
    const provider = new BundledCatalogProvider();
    const moviesPopular = provider.getCatalog('movies', 'popular', null);
    const moviesAll = provider.getCatalog('movies', 'all', null);
    expect(moviesPopular.length).toBeGreaterThan(50);
    expect(moviesAll.length).toBeGreaterThanOrEqual(moviesPopular.length);

    const filtered = provider.getCatalog('movies', 'all', {
      decades: ['1990s'],
      genres: [],
      demographics: [],
    });
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((c) => c.year >= 1990 && c.year <= 1999)).toBe(true);
  });
});
