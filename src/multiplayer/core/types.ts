import type { MediaCard } from '@/types/media';
import type {
  AuthKind,
  PartySubPhase,
  PartyTurnResolutionPublic,
  RoomConfig,
  RoomPhase,
  StealClaimPublic,
} from '../protocol/messages';

export interface InternalPlayer {
  id: string;
  displayName: string;
  authKind: AuthKind;
  sessionToken: string;
  connectionId: string | null;
  connected: boolean;
  disconnectedAt: number | null;
  score: number;
  tokens: number;
  timeline: MediaCard[];
  turnOrderIndex: number;
}

export interface InternalSpectator {
  id: string;
  displayName: string;
  sessionToken: string;
  connectionId: string | null;
  connected: boolean;
}

export interface PendingPlacement {
  playerId: string;
  attemptedIndex: number;
  submittedAt: number;
  timedOut: boolean;
}

export interface InternalPartyState {
  subPhase: PartySubPhase;
  seed: string;
  turnOrder: string[];
  activeTurnPointer: number;
  turnNumber: number;
  deck: MediaCard[];
  currentCard: MediaCard | null;
  pendingPlacement: PendingPlacement | null;
  stealClaim: StealClaimPublic | null;
  turnEndsAt: number | null;
  stealEndsAt: number | null;
  lastResolution: PartyTurnResolutionPublic | null;
}

export interface InternalRoomState {
  roomCode: string;
  phase: RoomPhase;
  config: RoomConfig;
  hostId: string;
  seq: number;
  players: InternalPlayer[];
  spectators: InternalSpectator[];
  party: InternalPartyState | null;
  winnerIds: string[];
  startedAt: number | null;
  finishedAt: number | null;
  createdAt: number;
  updatedAt: number;
  lastActivityAt: number;
}

export interface ActionError {
  code: import('../protocol/errorCodes').ErrorCode;
  message: string;
}

export interface ModeActionContext {
  state: InternalRoomState;
  actorId: string;
  now: number;
  scheduleTimer: (
    kind: import('./ports').TimerKind,
    atMs: number,
  ) => Promise<void>;
  cancelTimer: (kind: import('./ports').TimerKind) => Promise<void>;
  emit: (message: import('../protocol/messages').ServerMessage) => void;
  finishGame: (
    reason: import('../protocol/messages').GameOverPayload['reason'],
  ) => Promise<void>;
}

export interface ModeActionResult {
  ok: boolean;
  error?: ActionError;
}
