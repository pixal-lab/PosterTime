import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Eye,
  Play,
  ShieldAlert,
  Sparkles,
  Timer,
  Trophy,
  UserMinus,
  Users,
} from 'lucide-react';
import { buildRoomInviteUrl } from '../client/identity';
import {
  MIN_ROOM_PLAYERS,
  PARTY_INITIAL_TOKENS_OPTIONS,
  PARTY_TARGET_SCORE_OPTIONS,
  PARTY_TURN_TIMER_OPTIONS,
  type RoomConfig,
  type RoomSnapshotPublic,
} from '../protocol/messages';

export interface RoomLobbyProps {
  snapshot: RoomSnapshotPublic;
  errorMessage: string | null;
  onUpdateConfig: (patch: Partial<RoomConfig>) => void;
  onStartMatch: () => void;
  onKickPlayer: (playerId: string) => void;
  onLeave: () => void;
}

export function RoomLobby({
  snapshot,
  errorMessage,
  onUpdateConfig,
  onStartMatch,
  onKickPlayer,
  onLeave,
}: RoomLobbyProps) {
  const [copied, setCopied] = useState(false);
  const isHost = snapshot.you.playerId === snapshot.hostId;
  const canStart = isHost && snapshot.players.length >= MIN_ROOM_PLAYERS;

  const handleCopyInvite = async () => {
    const inviteUrl = buildRoomInviteUrl(snapshot.roomCode);
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="min-h-[100dvh] h-[100dvh] w-full bg-slate-950 text-white flex flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto px-4 py-3 sm:py-6 flex flex-col items-center">
      <div className="w-full max-w-2xl space-y-3 sm:space-y-4 pb-3">
        {/* Cabecera */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onLeave}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Salir
          </button>

          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="inline-flex items-center gap-2 rounded-2xl border border-fuchsia-500/40 bg-fuchsia-500/10 hover:bg-fuchsia-500/20 px-4 py-2 text-sm font-black tracking-widest text-fuchsia-200 transition-colors cursor-pointer"
          >
            <span>{snapshot.roomCode}</span>
            {copied ? (
              <Check className="h-4 w-4 text-emerald-400" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Lista de jugadores */}
        <section className="rounded-3xl border border-slate-800 bg-slate-900/75 p-3 sm:p-4 space-y-2.5 sm:space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-sm font-extrabold text-white">
              <Users className="h-4 w-4 text-fuchsia-400" />
              Jugadores ({snapshot.players.length}/8)
            </h2>
            {snapshot.spectators.length > 0 && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                <Eye className="h-3.5 w-3.5" />
                {snapshot.spectators.length} espect.
              </span>
            )}
          </div>

          <ul className="grid grid-cols-2 gap-1.5 sm:gap-2">
            {snapshot.players.map((player) => (
              <li
                key={player.id}
                className={`flex items-center justify-between gap-1.5 rounded-2xl border px-2.5 py-2 sm:px-3 sm:py-2.5 ${
                  player.id === snapshot.you.playerId
                    ? 'border-indigo-500/50 bg-indigo-500/10'
                    : 'border-slate-800 bg-slate-950/70'
                }`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      player.connected ? 'bg-emerald-400' : 'bg-slate-600'
                    }`}
                  />
                  <span className="truncate text-sm font-bold">
                    {player.displayName}
                  </span>
                  {player.isHost && (
                    <Crown
                      aria-label="Host"
                      className="h-3.5 w-3.5 text-amber-400 shrink-0"
                    />
                  )}
                </span>

                {isHost && player.id !== snapshot.you.playerId && (
                  <button
                    type="button"
                    onClick={() => onKickPlayer(player.id)}
                    aria-label={`Expulsar a ${player.displayName}`}
                    className="rounded-lg p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300 transition-colors cursor-pointer"
                  >
                    <UserMinus className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>

        {/* Configuración de la sala */}
        <section className="rounded-3xl border border-slate-800 bg-slate-900/75 p-3 sm:p-4 space-y-3 sm:space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-white">
              Reglas de la partida
            </h2>
            {!isHost && (
              <span className="text-[11px] font-medium text-slate-400">
                Solo el host puede editar
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Categoría */}
            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-1.5">
                Categoría
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['movies', 'anime'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onUpdateConfig({ category: cat })}
                    className={`rounded-xl border py-2 text-xs font-bold transition-colors cursor-pointer disabled:cursor-default ${
                      snapshot.config.category === cat
                        ? 'border-indigo-400 bg-indigo-500/20 text-white'
                        : 'border-slate-800 bg-slate-950/70 text-slate-400'
                    }`}
                  >
                    {cat === 'movies' ? 'Películas' : 'Anime'}
                  </button>
                ))}
              </div>
            </div>

            {/* Dificultad */}
            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-1.5">
                Dificultad
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['popular', 'all'] as const).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onUpdateConfig({ difficulty: diff })}
                    className={`rounded-xl border py-2 text-xs font-bold transition-colors cursor-pointer disabled:cursor-default ${
                      snapshot.config.difficulty === diff
                        ? 'border-amber-400 bg-amber-500/20 text-white'
                        : 'border-slate-800 bg-slate-950/70 text-slate-400'
                    }`}
                  >
                    {diff === 'popular' ? 'Populares' : 'Todo'}
                  </button>
                ))}
              </div>
            </div>

            {/* Meta de cartas */}
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-1.5">
                <Trophy className="h-3 w-3 text-amber-400" />
                Meta de cartas
              </span>
              <div className="flex gap-1.5">
                {PARTY_TARGET_SCORE_OPTIONS.map((goal) => (
                  <button
                    key={goal}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onUpdateConfig({ targetScore: goal })}
                    className={`flex-1 rounded-xl border py-2 text-xs font-bold transition-colors cursor-pointer disabled:cursor-default ${
                      snapshot.config.targetScore === goal
                        ? 'border-amber-400 bg-amber-500/20 text-white'
                        : 'border-slate-800 bg-slate-950/70 text-slate-400'
                    }`}
                  >
                    {goal}
                  </button>
                ))}
              </div>
            </div>

            {/* Timer por turno */}
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-1.5">
                <Timer className="h-3 w-3 text-cyan-400" />
                Tiempo por turno
              </span>
              <div className="flex flex-wrap gap-1.5">
                {PARTY_TURN_TIMER_OPTIONS.map((secs) => (
                  <button
                    key={secs}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onUpdateConfig({ turnTimerSeconds: secs })}
                    className={`flex-1 min-w-[44px] rounded-xl border py-2 text-xs font-bold transition-colors cursor-pointer disabled:cursor-default ${
                      snapshot.config.turnTimerSeconds === secs
                        ? 'border-cyan-400 bg-cyan-500/20 text-white'
                        : 'border-slate-800 bg-slate-950/70 text-slate-400'
                    }`}
                  >
                    {secs === 0 ? '∞' : `${secs}s`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Comodines y robo */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-800">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                disabled={!isHost}
                checked={snapshot.config.stealEnabled}
                onChange={(e) =>
                  onUpdateConfig({ stealEnabled: e.target.checked })
                }
                className="accent-fuchsia-500"
              />
              <ShieldAlert className="h-4 w-4 text-fuchsia-400" />
              <span>Permitir "¡Robo!" ({snapshot.config.stealWindowSeconds}s)</span>
            </label>

            <div className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-violet-400" />
              <span className="text-xs text-slate-400">Fichas:</span>
              {PARTY_INITIAL_TOKENS_OPTIONS.map((count) => (
                <button
                  key={count}
                  type="button"
                  disabled={!isHost}
                  onClick={() => onUpdateConfig({ initialTokens: count })}
                  className={`rounded-lg border px-2 py-1 text-xs font-bold cursor-pointer disabled:cursor-default ${
                    snapshot.config.initialTokens === count
                      ? 'border-violet-400 bg-violet-500/20 text-white'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                  }`}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>
        </section>

      </div>
      </div>

      {/* Barra inferior fija: el botón de iniciar siempre queda visible en móvil */}
      <div className="shrink-0 w-full border-t border-slate-800/90 bg-slate-950/95 backdrop-blur-md px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col items-center">
        <div className="w-full max-w-2xl space-y-2">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-200 text-center"
            >
              {errorMessage}
            </div>
          )}

          {isHost ? (
            <button
              type="button"
              disabled={!canStart}
              onClick={onStartMatch}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-fuchsia-600 via-indigo-600 to-fuchsia-600 hover:from-fuchsia-500 hover:to-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed px-6 py-3.5 text-base font-extrabold text-white shadow-xl transition-all cursor-pointer"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>
                {canStart
                  ? 'Iniciar partida'
                  : `Esperando jugadores (${snapshot.players.length}/${MIN_ROOM_PLAYERS})`}
              </span>
            </button>
          ) : (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-center text-xs font-medium text-slate-400">
              Esperando a que el host inicie la partida…
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
