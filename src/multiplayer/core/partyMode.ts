import { shuffleDeck } from '../../engine/deck';
import {
  findCorrectInsertIndex,
  insertCardAt,
  isPlacementValid,
} from '../../engine/timeline';
import type { MediaCard } from '../../types/media';
import { ERROR_CODES } from '../protocol/errorCodes';
import {
  PROTOCOL_VERSION,
  type ClientMessage,
  type PartyTurnResolutionPublic,
} from '../protocol/messages';
import type { GameModeHandler } from './modeRegistry';
import type { TimerKind } from './ports';
import { toMysteryCardPublic } from './sanitizeState';
import type {
  InternalPartyState,
  InternalPlayer,
  ModeActionContext,
  ModeActionResult,
} from './types';

function makeEnvelope<T extends string, P>(
  type: T,
  payload: P,
  ts: number,
) {
  return { v: PROTOCOL_VERSION, type, ts, payload };
}

function getActivePlayer(
  ctx: ModeActionContext,
): InternalPlayer | undefined {
  const party = ctx.state.party;
  if (!party) return undefined;
  const activeId = party.turnOrder[party.activeTurnPointer];
  return ctx.state.players.find((p) => p.id === activeId);
}

function canAnyRivalSteal(
  ctx: ModeActionContext,
  activePlayerId: string,
): boolean {
  if (!ctx.state.config.stealEnabled) return false;
  return ctx.state.players.some(
    (p) => p.id !== activePlayerId && p.connected && p.tokens >= 1,
  );
}

function findNextTurnPointer(
  ctx: ModeActionContext,
  currentPointer: number,
): number {
  const party = ctx.state.party;
  if (!party || party.turnOrder.length === 0) return 0;

  const total = party.turnOrder.length;
  for (let offset = 1; offset <= total; offset += 1) {
    const candidateIdx = (currentPointer + offset) % total;
    const candidateId = party.turnOrder[candidateIdx];
    const candidate = ctx.state.players.find((p) => p.id === candidateId);
    if (candidate && candidate.connected) {
      return candidateIdx;
    }
  }
  return (currentPointer + 1) % total;
}

export class PartyModeHandler implements GameModeHandler {
  readonly id = 'party' as const;

  async startMatch(
    ctx: ModeActionContext,
    catalog: readonly MediaCard[],
    seed: string,
  ): Promise<ModeActionResult> {
    const { state } = ctx;
    const minRequiredCards = state.players.length + 1;

    if (catalog.length < minRequiredCards) {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.CATALOG_TOO_SMALL,
          message: `El catálogo filtrado tiene muy pocas cartas (${catalog.length}). Se necesitan al menos ${minRequiredCards}.`,
        },
      };
    }

    const shuffled = shuffleDeck(catalog, seed);
    let deckCursor = 0;

    state.players.forEach((player, index) => {
      const anchor = shuffled[deckCursor];
      deckCursor += 1;
      player.timeline = [anchor];
      player.score = 0;
      player.tokens = state.config.initialTokens;
      player.turnOrderIndex = index;
    });

    const firstCard = shuffled[deckCursor] ?? null;
    deckCursor += 1;
    const remainingDeck = shuffled.slice(deckCursor);

    const party: InternalPartyState = {
      subPhase: 'waiting_placement',
      seed,
      turnOrder: state.players.map((p) => p.id),
      activeTurnPointer: 0,
      turnNumber: 1,
      deck: remainingDeck,
      currentCard: firstCard,
      pendingPlacement: null,
      stealClaim: null,
      turnEndsAt: null,
      stealEndsAt: null,
      lastResolution: null,
    };

    state.party = party;
    state.phase = 'playing';
    state.winnerIds = [];
    state.startedAt = ctx.now;
    state.finishedAt = null;

    await this.beginTurn(ctx);
    return { ok: true };
  }

  async handleAction(
    ctx: ModeActionContext,
    message: ClientMessage,
  ): Promise<ModeActionResult> {
    const party = ctx.state.party;
    if (!party || ctx.state.phase !== 'playing') {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.INVALID_PHASE,
          message: 'La partida no está en curso.',
        },
      };
    }

    switch (message.type) {
      case 'party:place_card':
        return this.handlePlaceCard(ctx, message.payload.attemptedIndex);
      case 'party:skip_card':
        return this.handleSkipCard(ctx);
      case 'party:steal':
        return this.handleSteal(ctx, message.payload.proposedIndex);
      default:
        return {
          ok: false,
          error: {
            code: ERROR_CODES.INVALID_MESSAGE,
            message: `Acción no soportada en modo Party: "${message.type}".`,
          },
        };
    }
  }

  async handleTimer(ctx: ModeActionContext, kind: TimerKind): Promise<void> {
    const party = ctx.state.party;
    if (!party || ctx.state.phase !== 'playing') return;

    if (kind === 'turn_timeout' && party.subPhase === 'waiting_placement') {
      const activePlayer = getActivePlayer(ctx);
      if (!activePlayer || !party.currentCard) return;

      party.pendingPlacement = {
        playerId: activePlayer.id,
        attemptedIndex: 0,
        submittedAt: ctx.now,
        timedOut: true,
      };
      party.turnEndsAt = null;
      await this.resolveCurrentTurn(ctx);
      return;
    }

    if (kind === 'steal_window_end' && party.subPhase === 'steal_window') {
      party.stealEndsAt = null;
      await this.resolveCurrentTurn(ctx);
    }
  }

  async handlePlayerRemoved(
    ctx: ModeActionContext,
    removedPlayerId: string,
  ): Promise<void> {
    const party = ctx.state.party;
    if (!party || ctx.state.phase !== 'playing') return;

    const removedIdx = party.turnOrder.indexOf(removedPlayerId);
    if (removedIdx === -1) return;

    const wasActive = removedIdx === party.activeTurnPointer;
    party.turnOrder.splice(removedIdx, 1);

    if (ctx.state.players.length < 2) {
      await ctx.cancelTimer('turn_timeout');
      await ctx.cancelTimer('steal_window_end');
      await ctx.finishGame('insufficient_players');
      return;
    }

    if (party.stealClaim?.thiefId === removedPlayerId) {
      party.stealClaim = null;
    }

    if (removedIdx < party.activeTurnPointer) {
      party.activeTurnPointer -= 1;
    } else if (party.activeTurnPointer >= party.turnOrder.length) {
      party.activeTurnPointer = 0;
    }

    if (wasActive) {
      await ctx.cancelTimer('turn_timeout');
      await ctx.cancelTimer('steal_window_end');
      party.pendingPlacement = null;
      party.stealClaim = null;
      party.turnEndsAt = null;
      party.stealEndsAt = null;

      if (!party.currentCard) {
        await ctx.finishGame('deck_exhausted');
        return;
      }

      party.subPhase = 'waiting_placement';
      await this.beginTurn(ctx);
    }
  }

  private async handlePlaceCard(
    ctx: ModeActionContext,
    attemptedIndex: number,
  ): Promise<ModeActionResult> {
    const party = ctx.state.party!;
    if (party.subPhase !== 'waiting_placement') {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.INVALID_PHASE,
          message: 'No es momento de colocar carta.',
        },
      };
    }

    const activePlayer = getActivePlayer(ctx);
    if (!activePlayer || activePlayer.id !== ctx.actorId) {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.NOT_YOUR_TURN,
          message: 'No es tu turno.',
        },
      };
    }

    if (
      !Number.isInteger(attemptedIndex) ||
      attemptedIndex < 0 ||
      attemptedIndex > activePlayer.timeline.length
    ) {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.INVALID_INDEX,
          message: `Índice fuera de rango (0..${activePlayer.timeline.length}).`,
        },
      };
    }

    await ctx.cancelTimer('turn_timeout');
    party.turnEndsAt = null;
    party.pendingPlacement = {
      playerId: activePlayer.id,
      attemptedIndex,
      submittedAt: ctx.now,
      timedOut: false,
    };

    if (canAnyRivalSteal(ctx, activePlayer.id)) {
      const stealEndsAt = ctx.now + ctx.state.config.stealWindowSeconds * 1000;
      party.subPhase = 'steal_window';
      party.stealEndsAt = stealEndsAt;
      party.stealClaim = null;

      await ctx.scheduleTimer('steal_window_end', stealEndsAt);
      ctx.emit(
        makeEnvelope(
          'party:steal_window_opened',
          {
            activePlayerId: activePlayer.id,
            stealEndsAt,
          },
          ctx.now,
        ),
      );
      return { ok: true };
    }

    await this.resolveCurrentTurn(ctx);
    return { ok: true };
  }

  private async handleSkipCard(
    ctx: ModeActionContext,
  ): Promise<ModeActionResult> {
    const party = ctx.state.party!;
    if (party.subPhase !== 'waiting_placement') {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.INVALID_PHASE,
          message: 'Solo puedes saltar la carta antes de colocarla.',
        },
      };
    }

    const activePlayer = getActivePlayer(ctx);
    if (!activePlayer || activePlayer.id !== ctx.actorId) {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.NOT_YOUR_TURN,
          message: 'Solo el jugador de turno puede saltar la carta.',
        },
      };
    }

    if (activePlayer.tokens < 1) {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.NO_TOKENS,
          message: 'No te quedan fichas de comodín.',
        },
      };
    }

    if (party.deck.length === 0) {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.CATALOG_TOO_SMALL,
          message: 'No quedan cartas en el mazo para reemplazar.',
        },
      };
    }

    activePlayer.tokens -= 1;
    const [replacement, ...rest] = party.deck;
    party.currentCard = replacement;
    party.deck = rest;

    ctx.emit(
      makeEnvelope(
        'room:event',
        {
          kind: 'card_skipped' as const,
          playerId: activePlayer.id,
          displayName: activePlayer.displayName,
          tokensRemaining: activePlayer.tokens,
          currentCard: toMysteryCardPublic(replacement),
        },
        ctx.now,
      ),
    );

    return { ok: true };
  }

  private async handleSteal(
    ctx: ModeActionContext,
    proposedIndex: number,
  ): Promise<ModeActionResult> {
    const party = ctx.state.party!;
    if (party.subPhase !== 'steal_window') {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.STEAL_NOT_ALLOWED,
          message: 'La ventana de robo no está abierta.',
        },
      };
    }

    if (!ctx.state.config.stealEnabled) {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.STEAL_NOT_ALLOWED,
          message: 'El robo está desactivado en esta sala.',
        },
      };
    }

    const activePlayer = getActivePlayer(ctx);
    if (!activePlayer || activePlayer.id === ctx.actorId) {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.STEAL_NOT_ALLOWED,
          message: 'No puedes robar tu propio turno.',
        },
      };
    }

    if (party.stealClaim !== null) {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.STEAL_ALREADY_CLAIMED,
          message: 'Otro jugador ya reclamó el robo de esta carta.',
        },
      };
    }

    const thief = ctx.state.players.find((p) => p.id === ctx.actorId);
    if (!thief) {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.PLAYER_NOT_FOUND,
          message: 'Jugador no encontrado.',
        },
      };
    }

    if (thief.tokens < 1) {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.NO_TOKENS,
          message: 'No tienes fichas de comodín para robar.',
        },
      };
    }

    if (
      !Number.isInteger(proposedIndex) ||
      proposedIndex < 0 ||
      proposedIndex > thief.timeline.length
    ) {
      return {
        ok: false,
        error: {
          code: ERROR_CODES.INVALID_INDEX,
          message: `Índice de robo fuera de rango (0..${thief.timeline.length}).`,
        },
      };
    }

    thief.tokens -= 1;
    party.stealClaim = {
      thiefId: thief.id,
      proposedIndex,
    };

    await ctx.cancelTimer('steal_window_end');
    party.stealEndsAt = null;
    await this.resolveCurrentTurn(ctx);
    return { ok: true };
  }

  private async beginTurn(ctx: ModeActionContext): Promise<void> {
    const party = ctx.state.party!;
    const activePlayer = getActivePlayer(ctx);
    if (!activePlayer || !party.currentCard) {
      await ctx.finishGame('deck_exhausted');
      return;
    }

    party.subPhase = 'waiting_placement';
    party.pendingPlacement = null;
    party.stealClaim = null;
    party.stealEndsAt = null;

    if (ctx.state.config.turnTimerSeconds > 0) {
      const turnEndsAt = ctx.now + ctx.state.config.turnTimerSeconds * 1000;
      party.turnEndsAt = turnEndsAt;
      await ctx.scheduleTimer('turn_timeout', turnEndsAt);
    } else {
      party.turnEndsAt = null;
      await ctx.cancelTimer('turn_timeout');
    }

    ctx.emit(
      makeEnvelope(
        'party:turn_started',
        {
          turnNumber: party.turnNumber,
          activePlayerId: activePlayer.id,
          currentCard: toMysteryCardPublic(party.currentCard)!,
          deckRemaining: party.deck.length,
          turnEndsAt: party.turnEndsAt,
        },
        ctx.now,
      ),
    );
  }

  private async resolveCurrentTurn(ctx: ModeActionContext): Promise<void> {
    const party = ctx.state.party!;
    const card = party.currentCard;
    const pending = party.pendingPlacement;
    const activePlayer = getActivePlayer(ctx);

    if (!card || !pending || !activePlayer) {
      return;
    }

    party.subPhase = 'resolving';

    const activePlayerCorrect =
      !pending.timedOut &&
      isPlacementValid(activePlayer.timeline, card, pending.attemptedIndex);

    let stealResult: PartyTurnResolutionPublic['steal'] = null;
    let winnerPlayerId: string | null = null;
    let insertedIndex: number | null = null;
    let outcome: PartyTurnResolutionPublic['outcome'];

    if (party.stealClaim) {
      const thief = ctx.state.players.find(
        (p) => p.id === party.stealClaim!.thiefId,
      );
      const thiefCorrect = thief
        ? isPlacementValid(thief.timeline, card, party.stealClaim.proposedIndex)
        : false;

      stealResult = {
        thiefId: party.stealClaim.thiefId,
        proposedIndex: party.stealClaim.proposedIndex,
        thiefCorrect,
      };

      if (activePlayerCorrect) {
        // Regla acordada: empate de robo favorece al defensor.
        const idx = pending.attemptedIndex;
        activePlayer.timeline = insertCardAt(activePlayer.timeline, card, idx);
        activePlayer.score += 1;
        winnerPlayerId = activePlayer.id;
        insertedIndex = idx;
        outcome = 'steal_blocked_by_defender';
      } else if (thief && thiefCorrect) {
        const idx = party.stealClaim.proposedIndex;
        thief.timeline = insertCardAt(thief.timeline, card, idx);
        thief.score += 1;
        winnerPlayerId = thief.id;
        insertedIndex = idx;
        outcome = 'steal_hit';
      } else {
        outcome = 'both_miss';
        insertedIndex = findCorrectInsertIndex(
          activePlayer.timeline,
          card,
          pending.attemptedIndex,
        );
      }
    } else if (activePlayerCorrect) {
      const idx = pending.attemptedIndex;
      activePlayer.timeline = insertCardAt(activePlayer.timeline, card, idx);
      activePlayer.score += 1;
      winnerPlayerId = activePlayer.id;
      insertedIndex = idx;
      outcome = 'defender_hit';
    } else {
      outcome = pending.timedOut ? 'timeout' : 'defender_miss';
      insertedIndex = findCorrectInsertIndex(
        activePlayer.timeline,
        card,
        pending.attemptedIndex,
      );
    }

    const resolution: PartyTurnResolutionPublic = {
      turnNumber: party.turnNumber,
      card,
      activePlayerId: activePlayer.id,
      attemptedIndex: pending.timedOut ? null : pending.attemptedIndex,
      timedOut: pending.timedOut,
      activePlayerCorrect,
      steal: stealResult,
      winnerPlayerId,
      insertedIndex,
      outcome,
    };

    party.lastResolution = resolution;
    party.pendingPlacement = null;
    party.stealClaim = null;
    party.turnEndsAt = null;
    party.stealEndsAt = null;

    ctx.emit(makeEnvelope('party:turn_resolved', resolution, ctx.now));

    // Comprobar condición de victoria por puntaje objetivo
    const winner = ctx.state.players.find(
      (p) => p.score >= ctx.state.config.targetScore,
    );
    if (winner) {
      await ctx.finishGame('target_reached');
      return;
    }

    // Comprobar agotamiento del mazo
    if (party.deck.length === 0) {
      party.currentCard = null;
      await ctx.finishGame('deck_exhausted');
      return;
    }

    // Siguiente turno
    const [nextCard, ...restDeck] = party.deck;
    party.currentCard = nextCard;
    party.deck = restDeck;
    party.turnNumber += 1;
    party.activeTurnPointer = findNextTurnPointer(ctx, party.activeTurnPointer);

    await this.beginTurn(ctx);
  }
}
