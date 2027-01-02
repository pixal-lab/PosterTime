import type { GameFilters } from '@/engine/filters';
import type { Difficulty, GameMode, MediaCard } from '@/types/media';
import type { ErrorCode } from './errorCodes';

export const PROTOCOL_VERSION = 1 as const;
export const MAX_PAYLOAD_BYTES = 4096;
export const MAX_ROOM_PLAYERS = 8;
export const MIN_ROOM_PLAYERS = 2;
export const MIN_DISPLAY_NAME_LENGTH = 1;
export const MAX_DISPLAY_NAME_LENGTH = 24;
export const ROOM_CODE_REGEX = /^[A-Z0-9]{4,6}$/;

export const PARTY_TARGET_SCORE_OPTIONS = [8, 10, 12] as const;
export const PARTY_TURN_TIMER_OPTIONS = [0, 20, 30, 45, 60] as const;
export const PARTY_INITIAL_TOKENS_OPTIONS = [0, 1, 2, 3, 5] as const;

export type MultiplayerModeId = 'party';

export type RoomPhase = 'lobby' | 'playing' | 'game_over';

export type PartySubPhase =
  | 'waiting_placement'
  | 'steal_window'
  | 'resolving';

export type AuthKind = 'guest' | 'oauth';

export interface PlayerIdentity {
  playerId: string;
  displayName: string;
  authKind: AuthKind;
}

export interface RoomConfig {
  modeId: MultiplayerModeId;
  category: GameMode;
  difficulty: Difficulty;
  filters: GameFilters | null;
  targetScore: number;
  /** Segundos por turno; `0` desactiva el temporizador. */
  turnTimerSeconds: number;
  stealEnabled: boolean;
  /** Duración de la ventana de robo en segundos. */
  stealWindowSeconds: number;
  initialTokens: number;
}

export const DEFAULT_ROOM_CONFIG: RoomConfig = {
  modeId: 'party',
  category: 'movies',
  difficulty: 'popular',
  filters: null,
  targetScore: 10,
  turnTimerSeconds: 30,
  stealEnabled: true,
  stealWindowSeconds: 7,
  initialTokens: 3,
};

/** Vista pública de la carta misteriosa: nunca incluye título ni año. */
export interface MysteryCardPublic {
  id: string;
  posterUrl: string;
}

export interface PublicPlayerSummary {
  id: string;
  displayName: string;
  authKind: AuthKind;
  isHost: boolean;
  connected: boolean;
  score: number;
  tokens: number;
  timeline: MediaCard[];
  turnOrderIndex: number;
}

export interface PublicSpectatorSummary {
  id: string;
  displayName: string;
  connected: boolean;
}

export interface StealClaimPublic {
  thiefId: string;
  proposedIndex: number;
}

export interface PartyTurnResolutionPublic {
  turnNumber: number;
  card: MediaCard;
  activePlayerId: string;
  attemptedIndex: number | null;
  timedOut: boolean;
  activePlayerCorrect: boolean;
  steal: {
    thiefId: string;
    proposedIndex: number;
    thiefCorrect: boolean;
  } | null;
  winnerPlayerId: string | null;
  insertedIndex: number | null;
  outcome: 'defender_hit' | 'steal_hit' | 'steal_blocked_by_defender' | 'both_miss' | 'defender_miss' | 'timeout';
}

export interface PartyStatePublic {
  subPhase: PartySubPhase;
  activePlayerId: string | null;
  turnNumber: number;
  currentCard: MysteryCardPublic | null;
  deckRemaining: number;
  turnEndsAt: number | null;
  stealEndsAt: number | null;
  stealClaim: StealClaimPublic | null;
  lastResolution: PartyTurnResolutionPublic | null;
  pendingPlacementSubmitted: boolean;
}

export interface RoomStandingEntry {
  playerId: string;
  displayName: string;
  score: number;
  tokens: number;
  rank: number;
}

export interface RoomSnapshotPublic {
  roomCode: string;
  phase: RoomPhase;
  config: RoomConfig;
  hostId: string;
  players: PublicPlayerSummary[];
  spectators: PublicSpectatorSummary[];
  party: PartyStatePublic | null;
  standings: RoomStandingEntry[];
  winnerIds: string[];
  you: {
    playerId: string;
    role: 'player' | 'spectator';
    sessionToken: string;
  };
  serverTime: number;
}

export interface WsEnvelope<TType extends string, TPayload> {
  v: typeof PROTOCOL_VERSION;
  type: TType;
  seq?: number;
  requestId?: string;
  ts: number;
  payload: TPayload;
}

// --- Payloads Cliente -> Servidor ---

export interface JoinRoomPayload {
  roomCode: string;
  displayName: string;
  sessionToken?: string;
  asSpectator?: boolean;
}

export interface UpdateConfigPayload {
  config: Partial<RoomConfig>;
}

export interface KickPlayerPayload {
  targetPlayerId: string;
}

export interface PlaceCardPayload {
  attemptedIndex: number;
}

export interface StealPayload {
  proposedIndex: number;
}

export type ClientMessage =
  | WsEnvelope<'room:join', JoinRoomPayload>
  | WsEnvelope<'room:update_config', UpdateConfigPayload>
  | WsEnvelope<'room:start', Record<string, never>>
  | WsEnvelope<'room:kick', KickPlayerPayload>
  | WsEnvelope<'room:rematch', Record<string, never>>
  | WsEnvelope<'party:place_card', PlaceCardPayload>
  | WsEnvelope<'party:skip_card', Record<string, never>>
  | WsEnvelope<'party:steal', StealPayload>
  | WsEnvelope<'ping', Record<string, never>>;

export type ClientMessageType = ClientMessage['type'];

// --- Payloads Servidor -> Cliente ---

export type RoomEventKind =
  | 'player_joined'
  | 'player_reconnected'
  | 'player_disconnected'
  | 'player_left'
  | 'player_kicked'
  | 'spectator_joined'
  | 'spectator_disconnected'
  | 'host_changed'
  | 'config_updated'
  | 'card_skipped';

export interface RoomEventPayload {
  kind: RoomEventKind;
  playerId?: string;
  displayName?: string;
  hostId?: string;
  config?: RoomConfig;
  tokensRemaining?: number;
  currentCard?: MysteryCardPublic | null;
}

export interface TurnStartedPayload {
  turnNumber: number;
  activePlayerId: string;
  currentCard: MysteryCardPublic;
  deckRemaining: number;
  turnEndsAt: number | null;
}

export interface StealWindowOpenedPayload {
  activePlayerId: string;
  stealEndsAt: number;
}

export interface GameOverPayload {
  winnerIds: string[];
  standings: RoomStandingEntry[];
  reason: 'target_reached' | 'deck_exhausted' | 'insufficient_players';
}

export interface ErrorPayload {
  code: ErrorCode;
  message: string;
  requestId?: string;
}

export type ServerMessage =
  | WsEnvelope<'room:snapshot', RoomSnapshotPublic>
  | WsEnvelope<'room:event', RoomEventPayload>
  | WsEnvelope<'party:turn_started', TurnStartedPayload>
  | WsEnvelope<'party:steal_window_opened', StealWindowOpenedPayload>
  | WsEnvelope<'party:turn_resolved', PartyTurnResolutionPublic>
  | WsEnvelope<'room:game_over', GameOverPayload>
  | WsEnvelope<'room:error', ErrorPayload>
  | WsEnvelope<'pong', { serverTime: number }>;

export type ServerMessageType = ServerMessage['type'];
