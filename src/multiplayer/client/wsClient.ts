import {
  PROTOCOL_VERSION,
  type ClientMessage,
  type RoomConfig,
  type ServerMessage,
} from '../protocol/messages';

export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'closed';

const DEFAULT_WS_BASE_URL = 'ws://127.0.0.1:8787';

export function resolveMultiplayerWsBaseUrl(): string {
  const envUrl = import.meta.env.VITE_MULTIPLAYER_WS_URL as string | undefined;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  return DEFAULT_WS_BASE_URL;
}

export function toHttpBaseUrl(wsBaseUrl: string): string {
  if (wsBaseUrl.startsWith('wss://')) {
    return `https://${wsBaseUrl.slice('wss://'.length)}`;
  }
  if (wsBaseUrl.startsWith('ws://')) {
    return `http://${wsBaseUrl.slice('ws://'.length)}`;
  }
  return wsBaseUrl.replace(/\/+$/, '');
}

export async function createRemoteRoom(
  config?: Partial<RoomConfig>,
  wsBaseUrl = resolveMultiplayerWsBaseUrl(),
): Promise<{ roomCode: string; phase: string; config: RoomConfig }> {
  const httpBase = toHttpBaseUrl(wsBaseUrl);
  const res = await fetch(`${httpBase}/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config ? { config } : {}),
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) detail = data.error;
    } catch {
      // keep default detail
    }
    throw new Error(`No se pudo crear la sala (${detail}).`);
  }

  return (await res.json()) as {
    roomCode: string;
    phase: string;
    config: RoomConfig;
  };
}

export interface WsTransportOptions {
  wsBaseUrl?: string;
  onMessage: (message: ServerMessage) => void;
  onStatusChange: (status: ConnectionStatus) => void;
  onOpen?: () => void;
}

export class WsTransportClient {
  private readonly wsBaseUrl: string;
  private readonly onMessage: (message: ServerMessage) => void;
  private readonly onStatusChange: (status: ConnectionStatus) => void;
  private readonly onOpen?: () => void;

  private socket: WebSocket | null = null;
  private roomCode: string | null = null;
  private intentionallyClosed = false;
  private reconnectAttempts = 0;
  private reconnectTimerId: number | null = null;
  private pingTimerId: number | null = null;

  constructor(options: WsTransportOptions) {
    this.wsBaseUrl = options.wsBaseUrl ?? resolveMultiplayerWsBaseUrl();
    this.onMessage = options.onMessage;
    this.onStatusChange = options.onStatusChange;
    this.onOpen = options.onOpen;
  }

  connect(roomCode: string): void {
    this.disconnect();
    this.roomCode = roomCode.toUpperCase();
    this.intentionallyClosed = false;
    this.reconnectAttempts = 0;
    this.openSocket(false);
  }

  send<T extends ClientMessage['type']>(
    type: T,
    payload: Extract<ClientMessage, { type: T }>['payload'],
    requestId?: string,
  ): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return false;
    }
    const envelope: ClientMessage = {
      v: PROTOCOL_VERSION,
      type,
      ts: Date.now(),
      ...(requestId ? { requestId } : {}),
      payload,
    } as ClientMessage;
    this.socket.send(JSON.stringify(envelope));
    return true;
  }

  disconnect(): void {
    this.intentionallyClosed = true;
    this.clearTimers();
    if (this.socket) {
      const ws = this.socket;
      this.socket = null;
      try {
        ws.close(1000, 'client_leave');
      } catch {
        // ignore close error
      }
    }
    this.onStatusChange('closed');
  }

  private openSocket(isReconnect: boolean): void {
    if (!this.roomCode) return;
    this.onStatusChange(isReconnect ? 'reconnecting' : 'connecting');

    const ws = new WebSocket(`${this.wsBaseUrl}/ws/${this.roomCode}`);
    this.socket = ws;

    ws.addEventListener('open', () => {
      if (this.socket !== ws) return;
      this.reconnectAttempts = 0;
      this.onStatusChange('connected');
      this.startPingLoop();
      this.onOpen?.();
    });

    ws.addEventListener('message', (event) => {
      if (this.socket !== ws) return;
      if (typeof event.data !== 'string') return;
      try {
        const parsed = JSON.parse(event.data) as ServerMessage;
        this.onMessage(parsed);
      } catch {
        // Ignore malformed server payload
      }
    });

    ws.addEventListener('close', () => {
      if (this.socket !== ws) return;
      this.socket = null;
      this.stopPingLoop();
      if (this.intentionallyClosed) {
        this.onStatusChange('closed');
        return;
      }
      this.scheduleReconnect();
    });

    ws.addEventListener('error', () => {
      // El evento `close` siguiente gestionará la reconexión.
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= 6) {
      this.onStatusChange('closed');
      return;
    }
    const delayMs = Math.min(8000, 750 * 2 ** this.reconnectAttempts);
    this.reconnectAttempts += 1;
    this.onStatusChange('reconnecting');
    this.reconnectTimerId = window.setTimeout(() => {
      this.reconnectTimerId = null;
      if (!this.intentionallyClosed) {
        this.openSocket(true);
      }
    }, delayMs);
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimerId = window.setInterval(() => {
      this.send('ping', {});
    }, 25_000);
  }

  private stopPingLoop(): void {
    if (this.pingTimerId !== null) {
      window.clearInterval(this.pingTimerId);
      this.pingTimerId = null;
    }
  }

  private clearTimers(): void {
    this.stopPingLoop();
    if (this.reconnectTimerId !== null) {
      window.clearTimeout(this.reconnectTimerId);
      this.reconnectTimerId = null;
    }
  }
}
