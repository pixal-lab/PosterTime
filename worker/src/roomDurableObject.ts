import { RoomController } from '@/multiplayer/core';
import type { RoomConfig } from '@/multiplayer/protocol';
import {
  DurableObjectConnectionHub,
  DurableObjectRoomStore,
  DurableObjectTimerScheduler,
} from './adapters';
import { BundledCatalogProvider } from './catalogProvider';
import type {
  CfDurableObjectState,
  CfResponseInit,
  CfWebSocketPair,
  WorkerEnv,
} from './cfTypes';
import { jsonResponse } from './httpHelpers';

declare const WebSocketPair: {
  new (): CfWebSocketPair;
};

const SHARED_CATALOGS = new BundledCatalogProvider();

export class RoomDurableObject {
  private readonly store: DurableObjectRoomStore;
  private readonly timers: DurableObjectTimerScheduler;
  private readonly hub: DurableObjectConnectionHub;
  private controller: RoomController | null = null;
  private roomCode: string | null = null;

  constructor(
    private readonly state: CfDurableObjectState,
    _env: WorkerEnv,
  ) {
    this.store = new DurableObjectRoomStore(state.storage);
    this.timers = new DurableObjectTimerScheduler(state.storage);
    this.hub = new DurableObjectConnectionHub();
  }

  private getController(roomCode: string): RoomController {
    if (!this.controller || this.roomCode !== roomCode) {
      this.roomCode = roomCode;
      this.controller = new RoomController({
        roomCode,
        store: this.store,
        timers: this.timers,
        hub: this.hub,
        catalogs: SHARED_CATALOGS,
      });
    }
    return this.controller;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const roomCode = (
      url.searchParams.get('code') ??
      request.headers.get('X-Room-Code') ??
      this.roomCode ??
      ''
    ).toUpperCase();

    if (!roomCode) {
      return jsonResponse({ error: 'Missing room code' }, 400);
    }

    const controller = this.getController(roomCode);

    // Inicialización explícita desde POST /rooms
    if (request.method === 'POST' && url.pathname === '/init') {
      let initialConfig: Partial<RoomConfig> | undefined;
      try {
        const body = (await request.json()) as { config?: Partial<RoomConfig> };
        initialConfig = body?.config;
      } catch {
        initialConfig = undefined;
      }

      const existing = await controller.ensureLoaded();
      if (existing) {
        return jsonResponse({ exists: true, roomCode }, 409);
      }

      const created = await controller.createRoom(initialConfig);
      return jsonResponse(
        {
          roomCode: created.roomCode,
          phase: created.phase,
          config: created.config,
        },
        201,
      );
    }

    // Estado ligero para depuración / comprobación rápida
    if (request.method === 'GET' && url.pathname === '/status') {
      const existing = await controller.ensureLoaded();
      if (!existing) {
        return jsonResponse({ exists: false, roomCode }, 404);
      }
      return jsonResponse({
        exists: true,
        roomCode: existing.roomCode,
        phase: existing.phase,
        playerCount: existing.players.length,
        spectatorCount: existing.spectators.length,
      });
    }

    // Upgrade a WebSocket
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return jsonResponse({ error: 'Expected WebSocket upgrade' }, 426);
    }

    const pair = new WebSocketPair();
    const clientSocket = pair[0];
    const serverSocket = pair[1];
    serverSocket.accept();

    const connectionId = crypto.randomUUID();
    this.hub.register(connectionId, serverSocket);

    serverSocket.addEventListener('message', (event) => {
      const raw =
        typeof event.data === 'string'
          ? event.data
          : new TextDecoder().decode(event.data);
      void controller.handleRawMessage(connectionId, raw);
    });

    const onDisconnect = () => {
      this.hub.unregister(connectionId);
      void controller.handleDisconnect(connectionId);
    };

    serverSocket.addEventListener('close', onDisconnect);
    serverSocket.addEventListener('error', onDisconnect);

    const init: CfResponseInit = {
      status: 101,
      webSocket: clientSocket,
    };
    return new Response(null, init);
  }

  async alarm(): Promise<void> {
    await this.state.blockConcurrencyWhile(async () => {
      const persisted = await this.store.load(this.roomCode ?? '');
      if (!persisted) return;

      const controller = this.getController(persisted.roomCode);
      const due = await this.timers.popDueTimers(Date.now());
      for (const kind of due) {
        await controller.handleTimer(kind);
      }
    });
  }
}
