import { Crown, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import type { GameOverPayload, RoomSnapshotPublic } from '../protocol/messages';

export interface PartyGameOverModalProps {
  snapshot: RoomSnapshotPublic;
  gameOver: GameOverPayload;
  onRematch: () => void;
  onLeave: () => void;
}

export function PartyGameOverModal({
  snapshot,
  gameOver,
  onRematch,
  onLeave,
}: PartyGameOverModalProps) {
  const isHost = snapshot.you.playerId === snapshot.hostId;
  const reasonLabel =
    gameOver.reason === 'target_reached'
      ? 'Meta de cartas alcanzada'
      : gameOver.reason === 'deck_exhausted'
        ? 'Se agotó el mazo'
        : 'Partida finalizada por falta de jugadores';

  return (
    <AppShell bodyClassName="px-4 py-3 sm:py-6 items-center justify-center">
      <div className="w-full max-w-md max-h-full rounded-3xl border border-slate-800 bg-slate-900/90 p-4 sm:p-6 shadow-2xl flex flex-col overflow-hidden gap-3 sm:gap-4">
        <div className="shrink-0 text-center space-y-1">
          <div className="inline-flex rounded-2xl bg-amber-400/15 p-2.5 text-amber-300">
            <Trophy className="h-6 w-6 sm:h-7 sm:w-7" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black">Fin de la partida</h2>
          <p className="text-xs font-medium text-slate-400">
            Sala {snapshot.roomCode} · {reasonLabel}
          </p>
        </div>

        <ol className="no-scrollbar flex-1 min-h-0 overflow-y-auto space-y-1.5 sm:space-y-2">
          {gameOver.standings.map((entry) => {
            const isWinner = gameOver.winnerIds.includes(entry.playerId);
            return (
              <li
                key={entry.playerId}
                className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 sm:px-4 sm:py-3 ${
                  isWinner
                    ? 'border-amber-400/60 bg-amber-400/10'
                    : 'border-slate-800 bg-slate-950/70'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <span className="w-6 text-center text-sm font-black text-slate-400">
                    #{entry.rank}
                  </span>
                  <span className="font-bold text-sm">{entry.displayName}</span>
                  {isWinner && <Crown className="h-4 w-4 text-amber-400" />}
                </span>

                <span className="inline-flex items-center gap-3 text-xs font-bold">
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Trophy className="h-3.5 w-3.5" />
                    {entry.score}
                  </span>
                  <span className="inline-flex items-center gap-1 text-violet-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    {entry.tokens}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>

        <div className="shrink-0 flex flex-col gap-2">
          {isHost ? (
            <button
              type="button"
              onClick={onRematch}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 hover:from-fuchsia-500 hover:to-indigo-500 px-5 py-2.5 sm:py-3 text-sm font-extrabold text-white transition-all cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Revancha en la misma sala
            </button>
          ) : (
            <p className="text-center text-xs text-slate-400 py-1">
              Esperando a que el host inicie una revancha…
            </p>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="w-full rounded-2xl border border-slate-700 bg-slate-800/70 hover:bg-slate-800 px-5 py-2 sm:py-2.5 text-sm font-bold text-slate-200 transition-colors cursor-pointer"
          >
            Volver al inicio
          </button>
        </div>
      </div>
    </AppShell>
  );
}
