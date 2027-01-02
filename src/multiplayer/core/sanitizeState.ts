import type {
  MysteryCardPublic,
  PartyStatePublic,
  PublicPlayerSummary,
  PublicSpectatorSummary,
  RoomSnapshotPublic,
  RoomStandingEntry,
} from '../protocol/messages';
import type { InternalPartyState, InternalPlayer, InternalRoomState } from './types';

export function toMysteryCardPublic(
  card: { id: string; posterUrl: string } | null,
): MysteryCardPublic | null {
  if (!card) return null;
  return {
    id: card.id,
    posterUrl: card.posterUrl,
  };
}

export function computeStandings(
  players: readonly InternalPlayer[],
): RoomStandingEntry[] {
  const sorted = [...players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.tokens !== a.tokens) return b.tokens - a.tokens;
    return a.turnOrderIndex - b.turnOrderIndex;
  });

  let lastRank = 1;
  return sorted.map((player, index) => {
    if (
      index > 0 &&
      (player.score < sorted[index - 1].score ||
        player.tokens < sorted[index - 1].tokens)
    ) {
      lastRank = index + 1;
    }
    return {
      playerId: player.id,
      displayName: player.displayName,
      score: player.score,
      tokens: player.tokens,
      rank: lastRank,
    };
  });
}

export function toPublicPartyState(
  party: InternalPartyState | null,
): PartyStatePublic | null {
  if (!party) return null;
  const activePlayerId =
    party.turnOrder.length > 0
      ? (party.turnOrder[party.activeTurnPointer] ?? null)
      : null;

  return {
    subPhase: party.subPhase,
    activePlayerId,
    turnNumber: party.turnNumber,
    // Regla anti-trampas: jamás exponer year/title/originalTitle de la carta actual.
    currentCard: toMysteryCardPublic(party.currentCard),
    deckRemaining: party.deck.length,
    turnEndsAt: party.turnEndsAt,
    stealEndsAt: party.stealEndsAt,
    stealClaim: party.stealClaim ? { ...party.stealClaim } : null,
    lastResolution: party.lastResolution,
    pendingPlacementSubmitted: party.pendingPlacement !== null,
  };
}

export function toRoomSnapshotPublic(
  state: InternalRoomState,
  viewerId: string,
  viewerRole: 'player' | 'spectator',
  viewerSessionToken: string,
  now: number,
): RoomSnapshotPublic {
  const players: PublicPlayerSummary[] = state.players.map((p) => ({
    id: p.id,
    displayName: p.displayName,
    authKind: p.authKind,
    isHost: p.id === state.hostId,
    connected: p.connected,
    score: p.score,
    tokens: p.tokens,
    timeline: p.timeline,
    turnOrderIndex: p.turnOrderIndex,
  }));

  const spectators: PublicSpectatorSummary[] = state.spectators.map((s) => ({
    id: s.id,
    displayName: s.displayName,
    connected: s.connected,
  }));

  return {
    roomCode: state.roomCode,
    phase: state.phase,
    config: state.config,
    hostId: state.hostId,
    players,
    spectators,
    party: toPublicPartyState(state.party),
    standings: computeStandings(state.players),
    winnerIds: [...state.winnerIds],
    you: {
      playerId: viewerId,
      role: viewerRole,
      sessionToken: viewerSessionToken,
    },
    serverTime: now,
  };
}
