import { useCallback, useEffect, useRef, useState } from 'react';
import { insertCardAt } from '@/engine/timeline';
import type {
  GameOverPayload,
  PartyTurnResolutionPublic,
  RoomConfig,
  RoomSnapshotPublic,
  ServerMessage,
} from '../protocol/messages';
import {
  loadRoomSessionToken,
  saveDisplayName,
  saveRoomSessionToken,
} from './identity';
import {
  createRemoteRoom,
  WsTransportClient,
  type ConnectionStatus,
} from './wsClient';

export interface UseMultiplayerRoomState {
  status: ConnectionStatus;
  snapshot: RoomSnapshotPublic | null;
  lastError: string | null;
  isCreating: boolean;
  gameOver: GameOverPayload | null;
  lastResolution: PartyTurnResolutionPublic | null;
}

function applyResolutionToSnapshot(
  prev: RoomSnapshotPublic,
  resolution: PartyTurnResolutionPublic,
): RoomSnapshotPublic {
  const players = prev.players.map((player) => {
    if (
      resolution.winnerPlayerId === player.id &&
      resolution.insertedIndex !== null
    ) {
      const nextTimeline = insertCardAt(
        player.timeline,
        resolution.card,
        resolution.insertedIndex,
      );
      return {
        ...player,
        score: player.score + 1,
        timeline: nextTimeline,
        tokens:
          resolution.steal?.thiefId === player.id
            ? Math.max(0, player.tokens - 1)
            : player.tokens,
      };
    }

    if (resolution.steal?.thiefId === player.id) {
      return {
        ...player,
        tokens: Math.max(0, player.tokens - 1),
      };
    }

    return player;
  });

  return {
    ...prev,
    players,
    party: prev.party
      ? {
          ...prev.party,
          subPhase: 'resolving',
          turnEndsAt: null,
          stealEndsAt: null,
          stealClaim: null,
          lastResolution: resolution,
          pendingPlacementSubmitted: false,
        }
      : null,
  };
}

export function useMultiplayerRoom() {
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [snapshot, setSnapshot] = useState<RoomSnapshotPublic | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [gameOver, setGameOver] = useState<GameOverPayload | null>(null);
  const [lastResolution, setLastResolution] =
    useState<PartyTurnResolutionPublic | null>(null);

  const clientRef = useRef<WsTransportClient | null>(null);
  const joinParamsRef = useRef<{
    roomCode: string;
    displayName: string;
    asSpectator?: boolean;
  } | null>(null);

  const handleServerMessage = useCallback((message: ServerMessage) => {
    switch (message.type) {
      case 'room:snapshot': {
        const snap = message.payload;
        saveRoomSessionToken(snap.roomCode, snap.you.sessionToken);
        setSnapshot(snap);
        setLastError(null);
        setLastResolution(snap.party?.lastResolution ?? null);
        if (snap.phase === 'game_over') {
          setGameOver({
            winnerIds: snap.winnerIds,
            standings: snap.standings,
            reason: 'target_reached',
          });
        } else {
          setGameOver(null);
        }
        break;
      }

      case 'room:event': {
        const ev = message.payload;
        setSnapshot((prev) => {
          if (!prev) return prev;
          switch (ev.kind) {
            case 'config_updated':
              return ev.config ? { ...prev, config: ev.config } : prev;
            case 'host_changed':
              return ev.hostId
                ? {
                    ...prev,
                    hostId: ev.hostId,
                    players: prev.players.map((p) => ({
                      ...p,
                      isHost: p.id === ev.hostId,
                    })),
                  }
                : prev;
            case 'player_disconnected':
              return {
                ...prev,
                players: prev.players.map((p) =>
                  p.id === ev.playerId ? { ...p, connected: false } : p,
                ),
              };
            case 'player_reconnected':
              return {
                ...prev,
                players: prev.players.map((p) =>
                  p.id === ev.playerId ? { ...p, connected: true } : p,
                ),
              };
            case 'player_joined': {
              if (!ev.playerId || !ev.displayName) return prev;
              if (prev.players.some((p) => p.id === ev.playerId)) return prev;
              return {
                ...prev,
                players: [
                  ...prev.players,
                  {
                    id: ev.playerId,
                    displayName: ev.displayName,
                    authKind: 'guest',
                    isHost: false,
                    connected: true,
                    score: 0,
                    tokens: prev.config.initialTokens,
                    timeline: [],
                    turnOrderIndex: prev.players.length,
                  },
                ],
              };
            }
            case 'player_kicked':
            case 'player_left':
              return {
                ...prev,
                players: prev.players.filter((p) => p.id !== ev.playerId),
              };
            case 'spectator_joined': {
              if (!ev.playerId || !ev.displayName) return prev;
              if (prev.spectators.some((s) => s.id === ev.playerId)) return prev;
              return {
                ...prev,
                spectators: [
                  ...prev.spectators,
                  {
                    id: ev.playerId,
                    displayName: ev.displayName,
                    connected: true,
                  },
                ],
              };
            }
            case 'spectator_disconnected':
              return {
                ...prev,
                spectators: prev.spectators.map((s) =>
                  s.id === ev.playerId ? { ...s, connected: false } : s,
                ),
              };
            case 'card_skipped':
              return {
                ...prev,
                players: prev.players.map((p) =>
                  p.id === ev.playerId && ev.tokensRemaining !== undefined
                    ? { ...p, tokens: ev.tokensRemaining }
                    : p,
                ),
                party: prev.party
                  ? {
                      ...prev.party,
                      currentCard: ev.currentCard ?? prev.party.currentCard,
                    }
                  : null,
              };
            default:
              return prev;
          }
        });
        break;
      }

      case 'party:turn_started': {
        setSnapshot((prev) => {
          if (!prev || !prev.party) return prev;
          return {
            ...prev,
            phase: 'playing',
            party: {
              ...prev.party,
              subPhase: 'waiting_placement',
              turnNumber: message.payload.turnNumber,
              activePlayerId: message.payload.activePlayerId,
              currentCard: message.payload.currentCard,
              deckRemaining: message.payload.deckRemaining,
              turnEndsAt: message.payload.turnEndsAt,
              stealEndsAt: null,
              stealClaim: null,
              pendingPlacementSubmitted: false,
            },
          };
        });
        break;
      }

      case 'party:steal_window_opened': {
        setSnapshot((prev) => {
          if (!prev || !prev.party) return prev;
          return {
            ...prev,
            party: {
              ...prev.party,
              subPhase: 'steal_window',
              turnEndsAt: null,
              stealEndsAt: message.payload.stealEndsAt,
              pendingPlacementSubmitted: true,
            },
          };
        });
        break;
      }

      case 'party:turn_resolved': {
        setLastResolution(message.payload);
        setSnapshot((prev) =>
          prev ? applyResolutionToSnapshot(prev, message.payload) : prev,
        );
        break;
      }

      case 'room:game_over': {
        setGameOver(message.payload);
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                phase: 'game_over',
                winnerIds: message.payload.winnerIds,
                standings: message.payload.standings,
              }
            : prev,
        );
        break;
      }

      case 'room:error': {
        setLastError(message.payload.message);
        break;
      }

      case 'pong':
        break;
    }
  }, []);

  const ensureClient = useCallback(() => {
    if (!clientRef.current) {
      clientRef.current = new WsTransportClient({
        onMessage: handleServerMessage,
        onStatusChange: setStatus,
        onOpen: () => {
          const params = joinParamsRef.current;
          if (!params) return;
          const token = loadRoomSessionToken(params.roomCode);
          clientRef.current?.send('room:join', {
            roomCode: params.roomCode,
            displayName: params.displayName,
            ...(token ? { sessionToken: token } : {}),
            ...(params.asSpectator ? { asSpectator: true } : {}),
          });
        },
      });
    }
    return clientRef.current;
  }, [handleServerMessage]);

  const joinRoom = useCallback(
    (roomCode: string, displayName: string, asSpectator = false) => {
      const normalizedCode = roomCode.trim().toUpperCase();
      const normalizedName = displayName.trim();
      saveDisplayName(normalizedName);
      setLastError(null);
      joinParamsRef.current = {
        roomCode: normalizedCode,
        displayName: normalizedName,
        asSpectator,
      };
      ensureClient().connect(normalizedCode);
    },
    [ensureClient],
  );

  const createRoom = useCallback(
    async (displayName: string, initialConfig?: Partial<RoomConfig>) => {
      setIsCreating(true);
      setLastError(null);
      try {
        const created = await createRemoteRoom(initialConfig);
        joinRoom(created.roomCode, displayName, false);
        return created.roomCode;
      } catch (err) {
        setLastError(
          err instanceof Error
            ? err.message
            : 'No se pudo conectar con el servidor multijugador.',
        );
        return null;
      } finally {
        setIsCreating(false);
      }
    },
    [joinRoom],
  );

  const leaveRoom = useCallback(() => {
    joinParamsRef.current = null;
    clientRef.current?.disconnect();
    setSnapshot(null);
    setGameOver(null);
    setLastResolution(null);
    setLastError(null);
    setStatus('idle');
  }, []);

  const updateConfig = useCallback((config: Partial<RoomConfig>) => {
    clientRef.current?.send('room:update_config', { config });
  }, []);

  const startMatch = useCallback(() => {
    clientRef.current?.send('room:start', {});
  }, []);

  const kickPlayer = useCallback((targetPlayerId: string) => {
    clientRef.current?.send('room:kick', { targetPlayerId });
  }, []);

  const rematch = useCallback(() => {
    clientRef.current?.send('room:rematch', {});
  }, []);

  const placeCard = useCallback((attemptedIndex: number) => {
    clientRef.current?.send('party:place_card', { attemptedIndex });
  }, []);

  const skipCard = useCallback(() => {
    clientRef.current?.send('party:skip_card', {});
  }, []);

  const steal = useCallback((proposedIndex: number) => {
    clientRef.current?.send('party:steal', { proposedIndex });
  }, []);

  useEffect(() => {
    return () => {
      clientRef.current?.disconnect();
    };
  }, []);

  return {
    status,
    snapshot,
    lastError,
    isCreating,
    gameOver,
    lastResolution,
    createRoom,
    joinRoom,
    leaveRoom,
    updateConfig,
    startMatch,
    kickPlayer,
    rematch,
    placeCard,
    skipCard,
    steal,
    clearError: () => setLastError(null),
  };
}
