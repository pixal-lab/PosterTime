import { describe, expect, it } from 'vitest';
import type { MediaCard } from '@/types/media';
import {
  DEFAULT_ROOM_GC_MS,
  FakeClock,
  InMemoryConnectionHub,
  InMemoryRoomStore,
  InMemoryTimerScheduler,
  RoomController,
  StaticCatalogProvider,
} from '@/multiplayer/core';
import { ERROR_CODES } from '@/multiplayer/protocol/errorCodes';
import {
  PROTOCOL_VERSION,
  type ClientMessage,
} from '@/multiplayer/protocol/messages';

function makeCards(count = 12): MediaCard[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `card-${idx + 1}`,
    title: `Movie ${idx + 1}`,
    originalTitle: `Original Movie ${idx + 1}`,
    year: 1980 + idx * 3,
    posterUrl: `https://example.com/posters/${idx + 1}.jpg`,
    genres: ['Acción'],
    externalUrl: `https://example.com/movies/${idx + 1}`,
  }));
}

function sendMsg<T extends ClientMessage['type']>(
  type: T,
  payload: Extract<ClientMessage, { type: T }>['payload'],
  ts: number,
  requestId?: string,
): ClientMessage {
  return {
    v: PROTOCOL_VERSION,
    type,
    ts,
    ...(requestId ? { requestId } : {}),
    payload,
  } as ClientMessage;
}

function findCorrectIndex(timeline: readonly MediaCard[], year: number): number {
  const idx = timeline.findIndex((c) => year < c.year);
  return idx === -1 ? timeline.length : idx;
}

function findWrongIndex(timeline: readonly MediaCard[], year: number): number {
  const correct = findCorrectIndex(timeline, year);
  return correct === 0 ? timeline.length : 0;
}

function setupRoom(cards = makeCards(14), initialConfig?: Record<string, unknown>) {
  const clock = new FakeClock();
  const store = new InMemoryRoomStore();
  const timers = new InMemoryTimerScheduler();
  const hub = new InMemoryConnectionHub();
  const catalogs = new StaticCatalogProvider(cards);
  const controller = new RoomController({
    roomCode: 'TEST',
    store,
    timers,
    hub,
    catalogs,
    clock,
    initialConfig,
  });

  async function join(connectionId: string, displayName: string, extra?: { sessionToken?: string; asSpectator?: boolean }) {
    hub.connect(connectionId);
    await controller.handleMessage(
      connectionId,
      sendMsg(
        'room:join',
        { roomCode: 'TEST', displayName, ...extra },
        clock.now(),
      ),
    );
    const snap = hub.lastMessageOfType('room:snapshot', connectionId);
    if (!snap) throw new Error(`No snapshot received for ${connectionId}`);
    return snap.payload;
  }

  return { clock, store, timers, hub, controller, join, cards };
}

describe('RoomController & PartyModeHandler', () => {
  it('enforces lobby host rules and requires at least 2 players to start', async () => {
    const { controller, hub, clock, join } = setupRoom();
    const p1 = await join('c1', 'Host');

    expect(p1.hostId).toBe(p1.you.playerId);

    // Start with 1 player fails
    await controller.handleMessage('c1', sendMsg('room:start', {}, clock.now(), 'req-1'));
    expect(hub.lastMessageOfType('room:error', 'c1')?.payload.code).toBe(
      ERROR_CODES.NOT_ENOUGH_PLAYERS,
    );

    await join('c2', 'Guest');

    // Guest cannot update config or start
    await controller.handleMessage(
      'c2',
      sendMsg('room:update_config', { config: { targetScore: 8 } }, clock.now()),
    );
    expect(hub.lastMessageOfType('room:error', 'c2')?.payload.code).toBe(
      ERROR_CODES.FORBIDDEN,
    );

    await controller.handleMessage('c2', sendMsg('room:start', {}, clock.now()));
    expect(hub.lastMessageOfType('room:error', 'c2')?.payload.code).toBe(
      ERROR_CODES.FORBIDDEN,
    );

    // Host updates config and starts
    await controller.handleMessage(
      'c1',
      sendMsg('room:update_config', { config: { targetScore: 8, stealEnabled: true } }, clock.now()),
    );
    await controller.handleMessage('c1', sendMsg('room:start', {}, clock.now()));

    const snapAfterStart = hub.lastMessageOfType('room:snapshot', 'c1')?.payload;
    expect(snapAfterStart?.phase).toBe('playing');
    expect(snapAfterStart?.config.targetScore).toBe(8);
  });

  it('never leaks mystery card metadata (year/title) before resolution', async () => {
    const { controller, hub, clock, join } = setupRoom();
    await join('c1', 'Alice');
    await join('c2', 'Bob');
    await controller.handleMessage('c1', sendMsg('room:start', {}, clock.now()));

    const snap = hub.lastMessageOfType('room:snapshot', 'c1')?.payload;
    const currentCard = snap?.party?.currentCard as unknown as Record<string, unknown>;
    expect(currentCard).toBeDefined();
    expect(currentCard.id).toBeTypeOf('string');
    expect(currentCard.posterUrl).toBeTypeOf('string');
    expect(currentCard.year).toBeUndefined();
    expect(currentCard.title).toBeUndefined();
    expect(currentCard.originalTitle).toBeUndefined();
    expect(currentCard.externalUrl).toBeUndefined();

    const turnStarted = hub.lastMessageOfType('party:turn_started', 'c2');
    const startedCard = turnStarted?.payload.currentCard as unknown as Record<string, unknown>;
    expect(startedCard.year).toBeUndefined();
    expect(startedCard.title).toBeUndefined();
  });

  it('resolves steal: defender hit blocks steal and thief loses 1 token', async () => {
    const { controller, hub, clock, join } = setupRoom();
    await join('c1', 'Alice');
    await join('c2', 'Bob');
    await controller.handleMessage('c1', sendMsg('room:start', {}, clock.now()));

    const internal = controller.getStateSnapshotForTests()!;
    const activePlayer = internal.players[0];
    const thief = internal.players[1];
    const currentYear = internal.party!.currentCard!.year;

    const correctIdx = findCorrectIndex(activePlayer.timeline, currentYear);
    const thiefIdx = findCorrectIndex(thief.timeline, currentYear);
    const initialTokens = thief.tokens;

    await controller.handleMessage(
      'c1',
      sendMsg('party:place_card', { attemptedIndex: correctIdx }, clock.now()),
    );
    expect(hub.lastMessageOfType('party:steal_window_opened')).toBeDefined();

    // Active player cannot steal own turn
    await controller.handleMessage(
      'c1',
      sendMsg('party:steal', { proposedIndex: 0 }, clock.now()),
    );
    expect(hub.lastMessageOfType('room:error', 'c1')?.payload.code).toBe(
      ERROR_CODES.STEAL_NOT_ALLOWED,
    );

    await controller.handleMessage(
      'c2',
      sendMsg('party:steal', { proposedIndex: thiefIdx }, clock.now()),
    );

    const resolution = hub.lastMessageOfType('party:turn_resolved')?.payload;
    expect(resolution?.outcome).toBe('steal_blocked_by_defender');
    expect(resolution?.winnerPlayerId).toBe(activePlayer.id);
    expect(resolution?.card.year).toBe(currentYear);

    const after = controller.getStateSnapshotForTests()!;
    expect(after.players[0].score).toBe(1);
    expect(after.players[1].score).toBe(0);
    expect(after.players[1].tokens).toBe(initialTokens - 1);
  });

  it('resolves steal: defender miss + thief hit awards card to thief', async () => {
    const { controller, hub, clock, join } = setupRoom();
    await join('c1', 'Alice');
    await join('c2', 'Bob');
    await controller.handleMessage('c1', sendMsg('room:start', {}, clock.now()));

    const internal = controller.getStateSnapshotForTests()!;
    const activePlayer = internal.players[0];
    const thief = internal.players[1];
    const currentYear = internal.party!.currentCard!.year;

    const wrongIdx = findWrongIndex(activePlayer.timeline, currentYear);
    const thiefCorrectIdx = findCorrectIndex(thief.timeline, currentYear);

    await controller.handleMessage(
      'c1',
      sendMsg('party:place_card', { attemptedIndex: wrongIdx }, clock.now()),
    );
    await controller.handleMessage(
      'c2',
      sendMsg('party:steal', { proposedIndex: thiefCorrectIdx }, clock.now()),
    );

    const resolution = hub.lastMessageOfType('party:turn_resolved')?.payload;
    expect(resolution?.outcome).toBe('steal_hit');
    expect(resolution?.winnerPlayerId).toBe(thief.id);

    const after = controller.getStateSnapshotForTests()!;
    expect(after.players[0].score).toBe(0);
    expect(after.players[1].score).toBe(1);
    expect(after.players[1].timeline.length).toBe(2);
  });

  it('supports wildcard skip card for active player', async () => {
    const { controller, hub, clock, join } = setupRoom();
    await join('c1', 'Alice');
    await join('c2', 'Bob');
    await controller.handleMessage('c1', sendMsg('room:start', {}, clock.now()));

    const before = controller.getStateSnapshotForTests()!;
    const oldCardId = before.party!.currentCard!.id;
    const oldTokens = before.players[0].tokens;

    await controller.handleMessage('c1', sendMsg('party:skip_card', {}, clock.now()));

    const after = controller.getStateSnapshotForTests()!;
    expect(after.party!.currentCard!.id).not.toBe(oldCardId);
    expect(after.players[0].tokens).toBe(oldTokens - 1);

    const skipEvent = hub.lastMessageOfType('room:event', 'c1');
    expect(skipEvent?.payload.kind).toBe('card_skipped');
    expect(
      (skipEvent?.payload.currentCard as unknown as Record<string, unknown>).year,
    ).toBeUndefined();
  });

  it('handles turn timeout and steal_window_end timers authoritatively', async () => {
    const { controller, hub, timers, clock, join } = setupRoom();
    await join('c1', 'Alice');
    await join('c2', 'Bob');
    await controller.handleMessage(
      'c1',
      sendMsg('room:update_config', { config: { turnTimerSeconds: 20, stealEnabled: false } }, clock.now()),
    );
    await controller.handleMessage('c1', sendMsg('room:start', {}, clock.now()));

    expect(timers.scheduled.has('turn_timeout')).toBe(true);
    clock.advance(20_000);
    await controller.handleTimer('turn_timeout');

    const resolution = hub.lastMessageOfType('party:turn_resolved')?.payload;
    expect(resolution?.timedOut).toBe(true);
    expect(resolution?.outcome).toBe('timeout');
    expect(resolution?.winnerPlayerId).toBeNull();
  });

  it('reconnects player by sessionToken and reassigns host when disconnected', async () => {
    const { controller, hub, join } = setupRoom();
    const alice = await join('c1', 'Alice');
    const bob = await join('c2', 'Bob');

    hub.disconnect('c1');
    await controller.handleDisconnect('c1');

    const hostChanged = hub.lastMessageOfType('room:event', 'c2');
    expect(hostChanged?.payload.kind).toBe('host_changed');
    expect(hostChanged?.payload.hostId).toBe(bob.you.playerId);

    // Reconnect Alice with same token
    const reconnected = await join('c1-new', 'Alice', {
      sessionToken: alice.you.sessionToken,
    });
    expect(reconnected.you.playerId).toBe(alice.you.playerId);
    expect(reconnected.players.find((p) => p.id === alice.you.playerId)?.connected).toBe(true);
    expect(controller.getStateSnapshotForTests()?.players.length).toBe(2);
  });

  it('lets late joiners enter as read-only spectators', async () => {
    const { controller, hub, clock, join } = setupRoom();
    await join('c1', 'Alice');
    await join('c2', 'Bob');
    await controller.handleMessage('c1', sendMsg('room:start', {}, clock.now()));

    const spectator = await join('c3', 'Viewer');
    expect(spectator.you.role).toBe('spectator');

    await controller.handleMessage(
      'c3',
      sendMsg('party:place_card', { attemptedIndex: 0 }, clock.now()),
    );
    expect(hub.lastMessageOfType('room:error', 'c3')?.payload.code).toBe(
      ERROR_CODES.FORBIDDEN,
    );
  });

  it('finishes game when targetScore is reached and supports rematch', async () => {
    const { controller, hub, clock, join } = setupRoom(makeCards(14), {
      targetScore: 1,
      stealEnabled: false,
    });
    await join('c1', 'Alice');
    await join('c2', 'Bob');
    await controller.handleMessage('c1', sendMsg('room:start', {}, clock.now()));

    const internal = controller.getStateSnapshotForTests()!;
    const correctIdx = findCorrectIndex(
      internal.players[0].timeline,
      internal.party!.currentCard!.year,
    );

    await controller.handleMessage(
      'c1',
      sendMsg('party:place_card', { attemptedIndex: correctIdx }, clock.now()),
    );

    const gameOver = hub.lastMessageOfType('room:game_over');
    expect(gameOver?.payload.reason).toBe('target_reached');
    expect(gameOver?.payload.winnerIds).toEqual([internal.players[0].id]);

    // Rematch resets to lobby
    await controller.handleMessage('c1', sendMsg('room:rematch', {}, clock.now()));
    const rematchSnap = hub.lastMessageOfType('room:snapshot', 'c1')?.payload;
    expect(rematchSnap?.phase).toBe('lobby');
    expect(rematchSnap?.players.every((p) => p.score === 0)).toBe(true);
  });

  it('rate limits noisy connections and garbage-collects inactive rooms', async () => {
    const { controller, hub, store, clock, join } = setupRoom();
    await join('c1', 'Alice');

    for (let i = 0; i < 25; i += 1) {
      await controller.handleRawMessage(
        'c1',
        JSON.stringify(sendMsg('ping', {}, clock.now())),
      );
    }
    expect(hub.lastMessageOfType('room:error', 'c1')?.payload.code).toBe(
      ERROR_CODES.RATE_LIMITED,
    );

    hub.disconnect('c1');
    await controller.handleDisconnect('c1');
    clock.advance(DEFAULT_ROOM_GC_MS + 1000);
    await controller.handleTimer('room_gc');

    expect(store.has('TEST')).toBe(false);
  });
});
