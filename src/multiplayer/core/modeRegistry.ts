import type { MediaCard } from '@/types/media';
import type { ClientMessage, MultiplayerModeId } from '../protocol/messages';
import type { TimerKind } from './ports';
import type { ModeActionContext, ModeActionResult } from './types';

export interface GameModeHandler {
  readonly id: MultiplayerModeId;
  /** Inicializa el estado específico del modo a partir del catálogo ya filtrado. */
  startMatch(
    ctx: ModeActionContext,
    catalog: readonly MediaCard[],
    seed: string,
  ): Promise<ModeActionResult>;
  /** Maneja acciones específicas del modo (ej. `party:*`, o futuro `race:*`). */
  handleAction(
    ctx: ModeActionContext,
    message: ClientMessage,
  ): Promise<ModeActionResult>;
  /** Reacciona a eventos de temporizador del modo. */
  handleTimer(
    ctx: ModeActionContext,
    kind: TimerKind,
  ): Promise<void>;
  /** Reacciona cuando un jugador abandona o es expulsado durante la partida. */
  handlePlayerRemoved(
    ctx: ModeActionContext,
    removedPlayerId: string,
  ): Promise<void>;
}

/**
 * Registro extensible de modos multijugador.
 * Permite agregar `race` (Carrera simultánea) u otros modos sin tocar RoomController.
 */
export class GameModeRegistry {
  private readonly handlers = new Map<MultiplayerModeId, GameModeHandler>();

  register(handler: GameModeHandler): this {
    this.handlers.set(handler.id, handler);
    return this;
  }

  get(id: MultiplayerModeId): GameModeHandler | undefined {
    return this.handlers.get(id);
  }

  has(id: MultiplayerModeId): boolean {
    return this.handlers.has(id);
  }

  list(): MultiplayerModeId[] {
    return [...this.handlers.keys()];
  }
}
