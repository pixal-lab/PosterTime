import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Timer,
  Trophy,
  Wifi,
  WifiOff,
  ZoomIn,
} from 'lucide-react';
import { PosterZoomModal } from '@/components/PosterZoomModal';
import type { ConnectionStatus } from '../client/wsClient';
import type {
  PartyTurnResolutionPublic,
  PublicPlayerSummary,
  RoomSnapshotPublic,
} from '../protocol/messages';

export interface PartyBoardProps {
  snapshot: RoomSnapshotPublic;
  connectionStatus: ConnectionStatus;
  lastResolution: PartyTurnResolutionPublic | null;
  errorMessage: string | null;
  onPlaceCard: (attemptedIndex: number) => void;
  onSkipCard: () => void;
  onSteal: (proposedIndex: number) => void;
  onLeave: () => void;
}

function useCountdownSeconds(targetMs: number | null | undefined): number | null {
  const [remaining, setRemaining] = useState<number | null>(() =>
    targetMs ? Math.max(0, Math.ceil((targetMs - Date.now()) / 1000)) : null,
  );

  useEffect(() => {
    if (!targetMs) {
      setRemaining(null);
      return;
    }
    const update = () => {
      setRemaining(Math.max(0, Math.ceil((targetMs - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [targetMs]);

  return remaining;
}

function formatOutcomeLabel(
  resolution: PartyTurnResolutionPublic,
  players: readonly PublicPlayerSummary[],
): string {
  const nameOf = (id: string | null | undefined) =>
    players.find((p) => p.id === id)?.displayName ?? 'Alguien';

  switch (resolution.outcome) {
    case 'defender_hit':
      return `${nameOf(resolution.activePlayerId)} acertó y sumó 1 punto`;
    case 'steal_blocked_by_defender':
      return `${nameOf(resolution.activePlayerId)} acertó y bloqueó el robo de ${nameOf(resolution.steal?.thiefId)}`;
    case 'steal_hit':
      return `¡Robo exitoso! ${nameOf(resolution.steal?.thiefId)} se llevó la carta`;
    case 'both_miss':
      return `Ambos fallaron (${nameOf(resolution.activePlayerId)} y ${nameOf(resolution.steal?.thiefId)})`;
    case 'timeout':
      return `Se agotó el tiempo de ${nameOf(resolution.activePlayerId)}`;
    case 'defender_miss':
      return `${nameOf(resolution.activePlayerId)} falló`;
  }
}

export function PartyBoard({
  snapshot,
  connectionStatus,
  lastResolution,
  errorMessage,
  onPlaceCard,
  onSkipCard,
  onSteal,
  onLeave,
}: PartyBoardProps) {
  const party = snapshot.party;
  const youId = snapshot.you.playerId;
  const isSpectator = snapshot.you.role === 'spectator';

  const myPlayer = snapshot.players.find((p) => p.id === youId) ?? null;
  const activePlayer =
    snapshot.players.find((p) => p.id === party?.activePlayerId) ?? null;

  const [inspectedPlayerId, setInspectedPlayerId] = useState<string>(
    myPlayer?.id ?? snapshot.players[0]?.id ?? '',
  );
  const [zoomUrl, setZoomUrl] = useState<{
    posterUrl: string;
    title?: string;
    year?: number;
  } | null>(null);

  const isMyTurn =
    !isSpectator &&
    party?.subPhase === 'waiting_placement' &&
    party.activePlayerId === youId;

  const canISteal =
    !isSpectator &&
    party?.subPhase === 'steal_window' &&
    party.activePlayerId !== youId &&
    (myPlayer?.tokens ?? 0) >= 1 &&
    party.stealClaim === null;

  const turnSecondsLeft = useCountdownSeconds(party?.turnEndsAt);
  const stealSecondsLeft = useCountdownSeconds(party?.stealEndsAt);

  // Cuando puedes robar, enfoca tu propia línea para facilitar pulsar dónde robar
  useEffect(() => {
    if (canISteal && myPlayer) {
      setInspectedPlayerId(myPlayer.id);
    } else if (isMyTurn && myPlayer) {
      setInspectedPlayerId(myPlayer.id);
    }
  }, [canISteal, isMyTurn, myPlayer]);

  const viewedPlayer =
    snapshot.players.find((p) => p.id === inspectedPlayerId) ??
    myPlayer ??
    snapshot.players[0] ??
    null;

  const showInteractiveSlots =
    viewedPlayer?.id === youId && (isMyTurn || canISteal);

  const handleSlotClick = (index: number) => {
    if (isMyTurn) {
      onPlaceCard(index);
    } else if (canISteal) {
      onSteal(index);
    }
  };

  if (!party) return null;

  return (
    <div className="min-h-[100dvh] w-full bg-slate-950 text-white flex flex-col">
      {/* HUD superior */}
      <header className="sticky top-0 z-20 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md px-3 sm:px-5 py-2.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onLeave}
              aria-label="Salir de la sala"
              className="rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 p-2 text-slate-300 transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <span className="rounded-lg bg-fuchsia-500/15 border border-fuchsia-500/30 px-2.5 py-1 text-xs font-black tracking-widest text-fuchsia-200">
              {snapshot.roomCode}
            </span>
            {isSpectator && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-300">
                <Eye className="h-3.5 w-3.5" />
                Espectador
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs font-bold">
            {party.subPhase === 'steal_window' && stealSecondsLeft !== null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-500/50 px-3 py-1 text-rose-200 animate-pulse">
                <ShieldAlert className="h-3.5 w-3.5" />
                ¡Robo! {stealSecondsLeft}s
              </span>
            )}
            {party.subPhase === 'waiting_placement' && turnSecondsLeft !== null && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 ${
                  turnSecondsLeft <= 7
                    ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                    : 'bg-cyan-500/10 border-cyan-500/40 text-cyan-200'
                }`}
              >
                <Timer className="h-3.5 w-3.5" />
                {turnSecondsLeft}s
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 border border-slate-800 px-2.5 py-1 text-slate-300">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              {snapshot.config.targetScore}
            </span>
            {connectionStatus === 'connected' ? (
              <Wifi
                aria-label="Conectado"
                className="h-4 w-4 text-emerald-400"
              />
            ) : (
              <WifiOff
                aria-label="Reconectando"
                className="h-4 w-4 text-amber-400"
              />
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-5 py-4 flex flex-col gap-4">
        {/* Tira de jugadores (en vivo + selector de línea) */}
        <section
          aria-label="Jugadores en sala"
          className="flex gap-2 overflow-x-auto pb-1"
        >
          {snapshot.players.map((player) => {
            const isActive = player.id === party.activePlayerId;
            const isViewed = player.id === viewedPlayer?.id;
            return (
              <button
                key={player.id}
                type="button"
                onClick={() => setInspectedPlayerId(player.id)}
                className={`shrink-0 rounded-2xl border px-3 py-2 text-left transition-all cursor-pointer min-w-[120px] ${
                  isViewed
                    ? 'border-indigo-400 bg-indigo-500/15'
                    : isActive
                      ? 'border-fuchsia-400/70 bg-fuchsia-500/10'
                      : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold truncate max-w-[90px]">
                    {player.displayName}
                    {player.id === youId ? ' (Tú)' : ''}
                  </span>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      player.connected ? 'bg-emerald-400' : 'bg-slate-600'
                    }`}
                  />
                </div>
                <div className="mt-1 flex items-center gap-2.5 text-[11px] font-bold text-slate-300">
                  <span className="inline-flex items-center gap-0.5 text-amber-300">
                    <Trophy className="h-3 w-3" />
                    {player.score}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-violet-300">
                    <Sparkles className="h-3 w-3" />
                    {player.tokens}
                  </span>
                </div>
              </button>
            );
          })}
        </section>

        {/* Zona central: Carta misteriosa */}
        <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col sm:flex-row items-center justify-center gap-5">
          {party.currentCard && (
            <div className="relative group w-32 sm:w-36 aspect-[2/3] rounded-2xl border-2 border-fuchsia-400/80 bg-slate-950 overflow-hidden shadow-xl shadow-fuchsia-500/15 shrink-0">
              <img
                src={party.currentCard.posterUrl}
                alt="Póster misterioso"
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() =>
                  setZoomUrl({ posterUrl: party.currentCard!.posterUrl })
                }
                aria-label="Ampliar póster actual"
                className="absolute bottom-2 right-2 rounded-full bg-slate-950/85 p-1.5 text-white hover:bg-indigo-600 transition-colors cursor-pointer"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="text-center sm:text-left space-y-2.5 max-w-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-fuchsia-300">
              Turno #{party.turnNumber} · {party.deckRemaining} en mazo
            </p>

            {party.subPhase === 'waiting_placement' && (
              <h2 className="text-lg font-extrabold text-white">
                {isMyTurn
                  ? '¡Es tu turno! Coloca este póster en tu línea'
                  : `Turno de ${activePlayer?.displayName ?? '…'}`}
              </h2>
            )}

            {party.subPhase === 'steal_window' && (
              <h2 className="text-lg font-extrabold text-rose-200">
                {canISteal
                  ? '¡Ventana de robo! Pulsa un slot en tu línea (1 ficha)'
                  : `${activePlayer?.displayName ?? ''} colocó carta. Esperando robos…`}
              </h2>
            )}

            {isMyTurn && (myPlayer?.tokens ?? 0) >= 1 && (
              <button
                type="button"
                onClick={onSkipCard}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/50 bg-violet-500/15 hover:bg-violet-500/25 px-3.5 py-2 text-xs font-bold text-violet-200 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Saltar carta (1 ficha · te quedan {myPlayer?.tokens})
              </button>
            )}

            {lastResolution && (
              <div className="rounded-2xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2 text-xs text-slate-200">
                <p className="font-bold text-amber-300">
                  Última carta: {lastResolution.card.title} ({lastResolution.card.year})
                </p>
                <p className="text-slate-300 mt-0.5">
                  {formatOutcomeLabel(lastResolution, snapshot.players)}
                </p>
              </div>
            )}

            {errorMessage && (
              <p role="alert" className="text-xs font-semibold text-rose-300">
                {errorMessage}
              </p>
            )}
          </div>
        </section>

        {/* Línea de tiempo del jugador inspeccionado */}
        {viewedPlayer && (
          <section className="rounded-3xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white">
                Línea de {viewedPlayer.displayName}
                {viewedPlayer.id === youId ? ' (Tú)' : ''}
              </h3>
              <span className="text-xs text-slate-400">
                {viewedPlayer.timeline.length} cartas
              </span>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              {showInteractiveSlots && (
                <button
                  type="button"
                  onClick={() => handleSlotClick(0)}
                  className={`shrink-0 h-36 w-14 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition-colors cursor-pointer ${
                    canISteal
                      ? 'border-rose-400/70 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
                      : 'border-indigo-400/70 bg-indigo-500/10 text-indigo-200 hover:bg-indigo-500/20'
                  }`}
                >
                  <Plus className="h-4 w-4" />
                  <span>{canISteal ? 'Robar' : 'Aquí'}</span>
                </button>
              )}

              {viewedPlayer.timeline.map((card, idx) => (
                <div key={card.id} className="flex items-center gap-2 shrink-0">
                  <div className="w-24 sm:w-28 rounded-2xl border border-slate-700 bg-slate-950 overflow-hidden shadow-md">
                    <div className="relative aspect-[2/3] w-full bg-slate-900">
                      <img
                        src={card.posterUrl}
                        alt={card.title}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute top-1.5 left-1.5 rounded-md bg-slate-950/90 px-1.5 py-0.5 text-[10px] font-extrabold text-indigo-300">
                        {card.year}
                      </span>
                    </div>
                    <p className="px-2 py-1.5 text-[10px] font-semibold text-slate-200 line-clamp-2 leading-tight">
                      {card.title}
                    </p>
                  </div>

                  {showInteractiveSlots && (
                    <button
                      type="button"
                      onClick={() => handleSlotClick(idx + 1)}
                      className={`shrink-0 h-36 w-14 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition-colors cursor-pointer ${
                        canISteal
                          ? 'border-rose-400/70 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
                          : 'border-indigo-400/70 bg-indigo-500/10 text-indigo-200 hover:bg-indigo-500/20'
                      }`}
                    >
                      <Plus className="h-4 w-4" />
                      <span>{canISteal ? 'Robar' : 'Aquí'}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {zoomUrl && (
        <PosterZoomModal
          posterUrl={zoomUrl.posterUrl}
          title={zoomUrl.title ?? 'Póster misterioso'}
          year={zoomUrl.year}
          onClose={() => setZoomUrl(null)}
        />
      )}
    </div>
  );
}
