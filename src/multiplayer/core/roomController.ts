import { generateRandomSeed } from '../../engine/deck';
import { ERROR_CODES, type ErrorCode } from '../protocol/errorCodes';
import {
  DEFAULT_ROOM_CONFIG,
  MAX_ROOM_PLAYERS,
  MIN_ROOM_PLAYERS,
  PROTOCOL_VERSION,
  type ClientMessage,
  type GameOverPayload,
  type RoomConfig,
  type ServerMessage,
} from '../protocol/messages';
import {
  parseAndValidateClientMessage,
  validateConfigPatch,
} from '../protocol/validators';
import { GameModeRegistry } from './modeRegistry';
import { PartyModeHandler } from './partyMode';
import {
  defaultIdGenerator,
  NoopMatchHistoryStore,
  systemClock,
  type CatalogProvider,
  type Clock,
  type ConnectionHub,
  type IdGenerator,
  type MatchHistoryStore,
  type RoomStore,
  type TimerKind,
  type TimerScheduler,
} from './ports';
import { computeStandings, toRoomSnapshotPublic } from './sanitizeState';
import type {
  InternalPlayer,
  InternalRoomState,
  InternalSpectator,
  ModeActionContext,
} from './types';

export const DEFAULT_ROOM_GC_MS = 30 * 60 * 1000; // 30 min de inactividad
export const DEFAULT_RATE_LIMIT_MAX_PER_WINDOW = 20;
export const DEFAULT_RATE_LIMIT_WINDOW_MS = 5000;

export interface RoomControllerOptions {
  roomCode: string;
  store: RoomStore;
  timers: TimerScheduler;
  hub: ConnectionHub;
  catalogs: CatalogProvider;
  history?: MatchHistoryStore;
  clock?: Clock;
  ids?: IdGenerator;
  modes?: GameModeRegistry;
  roomGcMs?: number;
  rateLimitMaxPerWindow?: number;
  rateLimitWindowMs?: number;
  initialConfig?: Partial<RoomConfig>;
}

interface ConnectionBinding {
  id: string;
  role: 'player' | 'spectator';
}

export class RoomController {
  private readonly roomCode: string;
  private readonly store: RoomStore;
  private readonly timers: TimerScheduler;
  private readonly hub: ConnectionHub;
  private readonly catalogs: CatalogProvider;
  private readonly history: MatchHistoryStore;
  private readonly clock: Clock;
  private readonly ids: IdGenerator;
  private readonly modes: GameModeRegistry;
  private readonly roomGcMs: number;
  private readonly rateLimitMax: number;
  private readonly rateLimitWindowMs: number;
  private readonly initialConfig: Partial<RoomConfig>;

  private state: InternalRoomState | null = null;
  private readonly connections = new Map<string, ConnectionBinding>();
  private readonly rateBuckets = new Map<string, number[]>();

  constructor(options: RoomControllerOptions) {
    this.roomCode = options.roomCode.toUpperCase();
    this.store = options.store;
    this.timers = options.timers;
    this.hub = options.hub;
    this.catalogs = options.catalogs;
    this.history = options.history ?? new NoopMatchHistoryStore();
    this.clock = options.clock ?? systemClock;
    this.ids = options.ids ?? defaultIdGenerator;
    this.roomGcMs = options.roomGcMs ?? DEFAULT_ROOM_GC_MS;
    this.rateLimitMax =
      options.rateLimitMaxPerWindow ?? DEFAULT_RATE_LIMIT_MAX_PER_WINDOW;
    this.rateLimitWindowMs =
      options.rateLimitWindowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS;
    this.initialConfig = options.initialConfig ?? {};

    if (options.modes) {
      this.modes = options.modes;
    } else {
      this.modes = new GameModeRegistry().register(new PartyModeHandler());
    }
  }

  /** Carga el estado persistido (si existe) antes de procesar eventos. */
  async ensureLoaded(): Promise<InternalRoomState | null> {
    if (!this.state) {
      this.state = await this.store.load(this.roomCode);
    }
    return this.state;
  }

  /** Crea una nueva sala en estado `lobby` (útil desde `POST /rooms` o tests). */
  async createRoom(config?: Partial<RoomConfig>): Promise<InternalRoomState> {
    const now = this.clock.now();
    const merged: RoomConfig = {
      ...DEFAULT_ROOM_CONFIG,
      ...this.initialConfig,
      ...config,
    };

    const state: InternalRoomState = {
      roomCode: this.roomCode,
      phase: 'lobby',
      config: merged,
      hostId: '',
      seq: 0,
      players: [],
      spectators: [],
      party: null,
      winnerIds: [],
      startedAt: null,
      finishedAt: null,
      createdAt: now,
      updatedAt: now,
      lastActivityAt: now,
    };

    this.state = state;
    await this.persistAndTouch(now);
    return state;
  }

  async handleRawMessage(
    connectionId: string,
    raw: string | unknown,
  ): Promise<void> {
    if (!this.checkRateLimit(connectionId)) {
      this.sendError(
        connectionId,
        ERROR_CODES.RATE_LIMITED,
        'Demasiados mensajes. Intenta de nuevo en unos segundos.',
      );
      return;
    }

    const validation = parseAndValidateClientMessage(raw);
    if (!validation.ok) {
      this.sendError(connectionId, validation.code, validation.message);
      return;
    }

    await this.handleMessage(connectionId, validation.value);
  }

  async handleMessage(
    connectionId: string,
    message: ClientMessage,
  ): Promise<void> {
    const now = this.clock.now();

    if (message.type === 'ping') {
      this.hub.sendTo(connectionId, {
        v: PROTOCOL_VERSION,
        type: 'pong',
        ts: now,
        ...(message.requestId ? { requestId: message.requestId } : {}),
        payload: { serverTime: now },
      });
      return;
    }

    await this.ensureLoaded();

    if (message.type === 'room:join') {
      await this.handleJoin(connectionId, message, now);
      return;
    }

    const binding = this.connections.get(connectionId);
    const state = this.state;
    if (!binding || !state) {
      this.sendError(
        connectionId,
        ERROR_CODES.UNAUTHORIZED,
        'Debes unirte a la sala primero.',
        message.requestId,
      );
      return;
    }

    switch (message.type) {
      case 'room:update_config':
        await this.handleUpdateConfig(connectionId, binding, message, now);
        break;
      case 'room:start':
        await this.handleStart(connectionId, binding, message.requestId, now);
        break;
      case 'room:kick':
        await this.handleKick(
          connectionId,
          binding,
          message.payload.targetPlayerId,
          message.requestId,
          now,
        );
        break;
      case 'room:rematch':
        await this.handleRematch(connectionId, binding, message.requestId, now);
        break;
      case 'party:place_card':
      case 'party:skip_card':
      case 'party:steal': {
        if (binding.role !== 'player') {
          this.sendError(
            connectionId,
            ERROR_CODES.FORBIDDEN,
            'Los espectadores no pueden ejecutar acciones de juego.',
            message.requestId,
          );
          return;
        }
        const handler = this.modes.get(state.config.modeId);
        if (!handler) {
          this.sendError(
            connectionId,
            ERROR_CODES.INTERNAL_ERROR,
            `Modo "${state.config.modeId}" no registrado.`,
            message.requestId,
          );
          return;
        }
        const result = await handler.handleAction(
          this.createModeContext(binding.id, now),
          message,
        );
        if (!result.ok && result.error) {
          this.sendError(
            connectionId,
            result.error.code,
            result.error.message,
            message.requestId,
          );
          return;
        }
        await this.persistAndTouch(now);
        break;
      }
      default: {
        const unhandled: never = message;
        this.sendError(
          connectionId,
          ERROR_CODES.INVALID_MESSAGE,
          'Acción no soportada.',
          (unhandled as { requestId?: string }).requestId,
        );
      }
    }
  }

  async handleDisconnect(connectionId: string): Promise<void> {
    this.rateBuckets.delete(connectionId);
    const binding = this.connections.get(connectionId);
    if (!binding) return;
    this.connections.delete(connectionId);

    const state = await this.ensureLoaded();
    if (!state) return;

    const now = this.clock.now();

    if (binding.role === 'player') {
      const player = state.players.find((p) => p.id === binding.id);
      if (!player) return;

      player.connected = false;
      player.connectionId = null;
      player.disconnectedAt = now;

      this.broadcast({
        v: PROTOCOL_VERSION,
        type: 'room:event',
        ts: now,
        payload: {
          kind: 'player_disconnected',
          playerId: player.id,
          displayName: player.displayName,
        },
      });

      this.maybeReassignHost(state, now);
    } else {
      const spectator = state.spectators.find((s) => s.id === binding.id);
      if (!spectator) return;

      spectator.connected = false;
      spectator.connectionId = null;

      this.broadcast({
        v: PROTOCOL_VERSION,
        type: 'room:event',
        ts: now,
        payload: {
          kind: 'spectator_disconnected',
          playerId: spectator.id,
          displayName: spectator.displayName,
        },
      });
    }

    await this.persistAndTouch(now);
  }

  async handleTimer(kind: TimerKind): Promise<void> {
    const state = await this.ensureLoaded();
    if (!state) return;

    const now = this.clock.now();

    if (kind === 'room_gc') {
      const anyConnected =
        state.players.some((p) => p.connected) ||
        state.spectators.some((s) => s.connected);
      if (!anyConnected && now - state.lastActivityAt >= this.roomGcMs) {
        await this.timers.cancelAll();
        await this.store.delete(this.roomCode);
        this.state = null;
        return;
      }
      await this.timers.schedule('room_gc', now + this.roomGcMs);
      return;
    }

    const handler = this.modes.get(state.config.modeId);
    if (!handler) return;

    await handler.handleTimer(this.createModeContext('', now), kind);
    await this.persistAndTouch(now);
  }

  getStateSnapshotForTests(): InternalRoomState | null {
    return this.state;
  }

  private async handleJoin(
    connectionId: string,
    message: Extract<ClientMessage, { type: 'room:join' }>,
    now: number,
  ): Promise<void> {
    const { displayName, sessionToken, asSpectator } = message.payload;

    // Auto-crea la sala si todavía no existe (permite flujo simple por código).
    let state = this.state;
    if (!state) {
      state = await this.createRoom();
    }

    // 1) Intento de reconexión por sessionToken (jugador existente)
    if (sessionToken) {
      const existingPlayer = state.players.find(
        (p) => p.sessionToken === sessionToken,
      );
      if (existingPlayer) {
        if (
          existingPlayer.connectionId &&
          existingPlayer.connectionId !== connectionId
        ) {
          this.connections.delete(existingPlayer.connectionId);
          this.hub.close(existingPlayer.connectionId, 1000, 'replaced');
        }
        existingPlayer.connectionId = connectionId;
        existingPlayer.connected = true;
        existingPlayer.disconnectedAt = null;
        existingPlayer.displayName = displayName;
        this.connections.set(connectionId, {
          id: existingPlayer.id,
          role: 'player',
        });

        this.sendSnapshot(connectionId, existingPlayer.id, 'player', sessionToken, now);
        this.broadcast(
          {
            v: PROTOCOL_VERSION,
            type: 'room:event',
            ts: now,
            payload: {
              kind: 'player_reconnected',
              playerId: existingPlayer.id,
              displayName: existingPlayer.displayName,
            },
          },
          connectionId,
        );
        await this.persistAndTouch(now);
        return;
      }

      const existingSpectator = state.spectators.find(
        (s) => s.sessionToken === sessionToken,
      );
      if (existingSpectator) {
        existingSpectator.connectionId = connectionId;
        existingSpectator.connected = true;
        existingSpectator.displayName = displayName;
        this.connections.set(connectionId, {
          id: existingSpectator.id,
          role: 'spectator',
        });
        this.sendSnapshot(
          connectionId,
          existingSpectator.id,
          'spectator',
          sessionToken,
          now,
        );
        await this.persistAndTouch(now);
        return;
      }
    }

    // 2) Nuevo ingreso: espectador si lo pide, si la partida ya empezó o si está llena
    const shouldJoinAsSpectator =
      Boolean(asSpectator) ||
      state.phase !== 'lobby' ||
      state.players.length >= MAX_ROOM_PLAYERS;

    if (shouldJoinAsSpectator) {
      const spectatorId = this.ids.nextId('spec');
      const token = this.ids.nextToken();
      const spectator: InternalSpectator = {
        id: spectatorId,
        displayName,
        sessionToken: token,
        connectionId,
        connected: true,
      };
      state.spectators.push(spectator);
      this.connections.set(connectionId, {
        id: spectatorId,
        role: 'spectator',
      });

      this.sendSnapshot(connectionId, spectatorId, 'spectator', token, now);
      this.broadcast(
        {
          v: PROTOCOL_VERSION,
          type: 'room:event',
          ts: now,
          payload: {
            kind: 'spectator_joined',
            playerId: spectatorId,
            displayName,
          },
        },
        connectionId,
      );
      await this.persistAndTouch(now);
      return;
    }

    // 3) Nuevo jugador en el lobby
    const playerId = this.ids.nextId('p');
    const token = this.ids.nextToken();
    const player: InternalPlayer = {
      id: playerId,
      displayName,
      authKind: 'guest',
      sessionToken: token,
      connectionId,
      connected: true,
      disconnectedAt: null,
      score: 0,
      tokens: state.config.initialTokens,
      timeline: [],
      turnOrderIndex: state.players.length,
    };

    state.players.push(player);
    if (!state.hostId) {
      state.hostId = player.id;
    }

    this.connections.set(connectionId, { id: playerId, role: 'player' });
    this.sendSnapshot(connectionId, playerId, 'player', token, now);
    this.broadcast(
      {
        v: PROTOCOL_VERSION,
        type: 'room:event',
        ts: now,
        payload: {
          kind: 'player_joined',
          playerId,
          displayName,
        },
      },
      connectionId,
    );
    await this.persistAndTouch(now);
  }

  private async handleUpdateConfig(
    connectionId: string,
    binding: ConnectionBinding,
    message: Extract<ClientMessage, { type: 'room:update_config' }>,
    now: number,
  ): Promise<void> {
    const state = this.state!;
    if (binding.id !== state.hostId) {
      this.sendError(
        connectionId,
        ERROR_CODES.FORBIDDEN,
        'Solo el host puede cambiar la configuración.',
        message.requestId,
      );
      return;
    }
    if (state.phase !== 'lobby') {
      this.sendError(
        connectionId,
        ERROR_CODES.INVALID_PHASE,
        'Solo puedes configurar la sala en el lobby.',
        message.requestId,
      );
      return;
    }

    const validated = validateConfigPatch(
      message.payload.config,
      state.config.category,
    );
    if (!validated.ok) {
      this.sendError(
        connectionId,
        validated.code,
        validated.message,
        message.requestId,
      );
      return;
    }

    state.config = {
      ...state.config,
      ...validated.value,
    };

    this.broadcast({
      v: PROTOCOL_VERSION,
      type: 'room:event',
      ts: now,
      payload: {
        kind: 'config_updated',
        config: state.config,
      },
    });
    await this.persistAndTouch(now);
  }

  private async handleStart(
    connectionId: string,
    binding: ConnectionBinding,
    requestId: string | undefined,
    now: number,
  ): Promise<void> {
    const state = this.state!;
    if (binding.id !== state.hostId) {
      this.sendError(
        connectionId,
        ERROR_CODES.FORBIDDEN,
        'Solo el host puede iniciar la partida.',
        requestId,
      );
      return;
    }
    if (state.phase !== 'lobby') {
      this.sendError(
        connectionId,
        ERROR_CODES.INVALID_PHASE,
        'La partida ya fue iniciada.',
        requestId,
      );
      return;
    }
    if (state.players.length < MIN_ROOM_PLAYERS) {
      this.sendError(
        connectionId,
        ERROR_CODES.NOT_ENOUGH_PLAYERS,
        `Se necesitan al menos ${MIN_ROOM_PLAYERS} jugadores para iniciar.`,
        requestId,
      );
      return;
    }

    const handler = this.modes.get(state.config.modeId);
    if (!handler) {
      this.sendError(
        connectionId,
        ERROR_CODES.INTERNAL_ERROR,
        `Modo "${state.config.modeId}" no disponible.`,
        requestId,
      );
      return;
    }

    const catalog = await this.catalogs.getCatalog(
      state.config.category,
      state.config.difficulty,
      state.config.filters,
    );
    const seed = generateRandomSeed();

    const result = await handler.startMatch(
      this.createModeContext(binding.id, now),
      catalog,
      seed,
    );
    if (!result.ok && result.error) {
      this.sendError(
        connectionId,
        result.error.code,
        result.error.message,
        requestId,
      );
      return;
    }

    // Enviar snapshot actualizado a todos para sincronizar anclas y orden inicial.
    this.broadcastSnapshots(now);
    await this.persistAndTouch(now);
  }

  private async handleKick(
    connectionId: string,
    binding: ConnectionBinding,
    targetPlayerId: string,
    requestId: string | undefined,
    now: number,
  ): Promise<void> {
    const state = this.state!;
    if (binding.id !== state.hostId) {
      this.sendError(
        connectionId,
        ERROR_CODES.FORBIDDEN,
        'Solo el host puede expulsar jugadores.',
        requestId,
      );
      return;
    }
    if (targetPlayerId === binding.id) {
      this.sendError(
        connectionId,
        ERROR_CODES.FORBIDDEN,
        'No puedes expulsarte a ti mismo.',
        requestId,
      );
      return;
    }

    const targetIndex = state.players.findIndex((p) => p.id === targetPlayerId);
    if (targetIndex === -1) {
      this.sendError(
        connectionId,
        ERROR_CODES.PLAYER_NOT_FOUND,
        'Jugador no encontrado.',
        requestId,
      );
      return;
    }

    const [removed] = state.players.splice(targetIndex, 1);
    if (removed.connectionId) {
      this.connections.delete(removed.connectionId);
      this.hub.close(removed.connectionId, 4001, 'kicked');
    }

    this.broadcast({
      v: PROTOCOL_VERSION,
      type: 'room:event',
      ts: now,
      payload: {
        kind: 'player_kicked',
        playerId: removed.id,
        displayName: removed.displayName,
      },
    });

    if (state.phase === 'playing') {
      const handler = this.modes.get(state.config.modeId);
      if (handler) {
        await handler.handlePlayerRemoved(
          this.createModeContext(binding.id, now),
          removed.id,
        );
      }
    }

    await this.persistAndTouch(now);
  }

  private async handleRematch(
    connectionId: string,
    binding: ConnectionBinding,
    requestId: string | undefined,
    now: number,
  ): Promise<void> {
    const state = this.state!;
    if (binding.id !== state.hostId) {
      this.sendError(
        connectionId,
        ERROR_CODES.FORBIDDEN,
        'Solo el host puede preparar la revancha.',
        requestId,
      );
      return;
    }
    if (state.phase !== 'game_over') {
      this.sendError(
        connectionId,
        ERROR_CODES.INVALID_PHASE,
        'La partida aún no ha terminado.',
        requestId,
      );
      return;
    }

    await this.timers.cancel('turn_timeout');
    await this.timers.cancel('steal_window_end');

    state.phase = 'lobby';
    state.party = null;
    state.winnerIds = [];
    state.startedAt = null;
    state.finishedAt = null;
    state.players.forEach((p, idx) => {
      p.score = 0;
      p.tokens = state.config.initialTokens;
      p.timeline = [];
      p.turnOrderIndex = idx;
    });

    this.broadcastSnapshots(now);
    await this.persistAndTouch(now);
  }

  private createModeContext(actorId: string, now: number): ModeActionContext {
    const state = this.state!;
    return {
      state,
      actorId,
      now,
      scheduleTimer: (kind, atMs) => this.timers.schedule(kind, atMs),
      cancelTimer: (kind) => this.timers.cancel(kind),
      emit: (message) => this.broadcast(message),
      finishGame: (reason) => this.finishGame(reason, now),
    };
  }

  private async finishGame(
    reason: GameOverPayload['reason'],
    now: number,
  ): Promise<void> {
    const state = this.state!;
    await this.timers.cancel('turn_timeout');
    await this.timers.cancel('steal_window_end');

    state.phase = 'game_over';
    state.finishedAt = now;

    const standings = computeStandings(state.players);
    const winnerIds =
      standings.length > 0
        ? standings.filter((s) => s.rank === 1).map((s) => s.playerId)
        : [];
    state.winnerIds = winnerIds;

    this.broadcast({
      v: PROTOCOL_VERSION,
      type: 'room:game_over',
      ts: now,
      payload: {
        winnerIds,
        standings,
        reason,
      },
    });

    await this.history.saveMatch({
      roomCode: state.roomCode,
      modeId: state.config.modeId,
      category: state.config.category,
      difficulty: state.config.difficulty,
      seed: state.party?.seed ?? '',
      startedAt: state.startedAt ?? now,
      finishedAt: now,
      reason,
      winnerIds,
      standings,
    });
  }

  private maybeReassignHost(state: InternalRoomState, now: number): void {
    const currentHost = state.players.find((p) => p.id === state.hostId);
    if (currentHost && currentHost.connected) return;

    const nextHost = state.players.find((p) => p.connected);
    if (!nextHost || nextHost.id === state.hostId) return;

    state.hostId = nextHost.id;
    this.broadcast({
      v: PROTOCOL_VERSION,
      type: 'room:event',
      ts: now,
      payload: {
        kind: 'host_changed',
        hostId: nextHost.id,
        displayName: nextHost.displayName,
      },
    });
  }

  private checkRateLimit(connectionId: string): boolean {
    const now = this.clock.now();
    const windowStart = now - this.rateLimitWindowMs;
    const recent = (this.rateBuckets.get(connectionId) ?? []).filter(
      (t) => t > windowStart,
    );
    if (recent.length >= this.rateLimitMax) {
      this.rateBuckets.set(connectionId, recent);
      return false;
    }
    recent.push(now);
    this.rateBuckets.set(connectionId, recent);
    return true;
  }

  private nextSeq(): number {
    if (!this.state) return 1;
    this.state.seq += 1;
    return this.state.seq;
  }

  private broadcast(message: ServerMessage, excludeConnectionId?: string): void {
    const stamped: ServerMessage = { ...message, seq: this.nextSeq() };
    if (!excludeConnectionId) {
      this.hub.broadcast(stamped);
      return;
    }
    for (const connId of this.hub.getConnectedIds()) {
      if (connId !== excludeConnectionId) {
        this.hub.sendTo(connId, stamped);
      }
    }
  }

  private sendSnapshot(
    connectionId: string,
    viewerId: string,
    viewerRole: 'player' | 'spectator',
    sessionToken: string,
    now: number,
  ): void {
    const state = this.state!;
    this.hub.sendTo(connectionId, {
      v: PROTOCOL_VERSION,
      type: 'room:snapshot',
      seq: this.nextSeq(),
      ts: now,
      payload: toRoomSnapshotPublic(
        state,
        viewerId,
        viewerRole,
        sessionToken,
        now,
      ),
    });
  }

  private broadcastSnapshots(now: number): void {
    const state = this.state!;
    for (const p of state.players) {
      if (p.connectionId && p.connected) {
        this.sendSnapshot(p.connectionId, p.id, 'player', p.sessionToken, now);
      }
    }
    for (const s of state.spectators) {
      if (s.connectionId && s.connected) {
        this.sendSnapshot(
          s.connectionId,
          s.id,
          'spectator',
          s.sessionToken,
          now,
        );
      }
    }
  }

  private sendError(
    connectionId: string,
    code: ErrorCode,
    message: string,
    requestId?: string,
  ): void {
    this.hub.sendTo(connectionId, {
      v: PROTOCOL_VERSION,
      type: 'room:error',
      ts: this.clock.now(),
      ...(requestId ? { requestId } : {}),
      payload: {
        code,
        message,
        ...(requestId ? { requestId } : {}),
      },
    });
  }

  private async persistAndTouch(now: number): Promise<void> {
    if (!this.state) return;
    this.state.updatedAt = now;
    this.state.lastActivityAt = now;
    await this.store.save(this.state);
    await this.timers.schedule('room_gc', now + this.roomGcMs);
  }
}
