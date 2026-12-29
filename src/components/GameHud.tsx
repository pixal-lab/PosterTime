import {
  CheckCircle2,
  Film,
  Flame,
  Heart,
  Home,
  Layers,
  RotateCcw,
  Target,
  Tv,
  XCircle,
} from 'lucide-react';
import type { GameSessionState } from '@/types/game';

export interface GameHudProps {
  session: GameSessionState;
  onRestart: () => void;
  onExitToMenu: () => void;
}

export function GameHud({ session, onRestart, onExitToMenu }: GameHudProps) {
  const ModeIcon = session.mode === 'movies' ? Film : Tv;
  const DiffIcon = session.difficulty === 'popular' ? Flame : Layers;

  const modeName = session.mode === 'movies' ? 'Películas' : 'Series de Anime';
  const diffName = session.difficulty === 'popular' ? 'Populares' : 'Todo';

  return (
    <aside
      aria-label="Panel de estado de la partida"
      className="order-2 md:order-1 shrink-0 w-full md:w-60 lg:w-64 md:h-full border-t md:border-t-0 md:border-r border-slate-800/85 bg-slate-900/95 backdrop-blur-md z-20 flex flex-row md:flex-col items-center md:items-stretch justify-between gap-2 px-3 py-2.5 md:p-5"
    >
      {/* Cabecera y modo (visible en barra lateral de escritorio) */}
      <div className="hidden md:block">
        <p className="text-xl font-extrabold tracking-tight text-white">
          Poster<span className="text-indigo-400">Time</span>
        </p>
        <div className="mt-3 flex flex-col gap-2">
          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-200">
            <ModeIcon className="h-4 w-4 text-indigo-400 shrink-0" />
            <span className="font-semibold">{modeName}</span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-300">
            <DiffIcon className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>Mazo {diffName}</span>
          </div>
        </div>
      </div>

      {/* Botón Inicio en móvil (izquierda de la barra inferior) */}
      <button
        type="button"
        onClick={onExitToMenu}
        aria-label="Cambiar modo"
        className="md:hidden inline-flex items-center justify-center rounded-xl border border-slate-800 bg-slate-950/80 hover:bg-slate-800 p-2.5 text-slate-300 transition-colors cursor-pointer"
      >
        <Home className="h-4 w-4" />
      </button>

      {/* Bloque central: Vidas, Puntaje e Historial de iconos */}
      <div className="flex flex-row md:flex-col items-center md:items-stretch gap-2.5 md:gap-3 md:my-auto">
        <div
          aria-label={`Vidas restantes: ${session.lives} de ${session.maxLives}`}
          className="rounded-xl md:rounded-2xl border border-slate-800 bg-slate-950/75 px-2.5 py-1.5 md:p-3.5"
        >
          <span className="hidden md:block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Vidas disponibles
          </span>
          <div className="flex items-center gap-1 md:gap-2">
            {Array.from({ length: session.maxLives }, (_, idx) => {
              const alive = idx < session.lives;
              return (
                <Heart
                  key={idx}
                  className={`h-4 w-4 md:h-5 md:w-5 transition-all duration-300 ${
                    alive
                      ? 'fill-rose-500 text-rose-500 scale-100'
                      : 'fill-slate-800 text-slate-700 scale-90'
                  }`}
                />
              );
            })}
            <span className="hidden md:inline ml-auto text-xs font-semibold text-slate-300">
              {session.lives} de {session.maxLives}
            </span>
          </div>
        </div>

        <div className="rounded-xl md:rounded-2xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 md:p-3.5">
          <span className="hidden md:block text-[11px] font-semibold uppercase tracking-wider text-indigo-300 mb-1.5">
            Meta de aciertos
          </span>
          <div className="inline-flex md:flex items-center gap-1.5 md:gap-2">
            <Target className="h-3.5 w-3.5 md:h-5 md:w-5 text-indigo-400 shrink-0" />
            <strong className="text-xs md:text-lg font-extrabold text-white">
              {session.score} de {session.targetScore}
            </strong>
          </div>
        </div>

        {session.history.length > 0 && (
          <div className="hidden md:block rounded-2xl border border-slate-800 bg-slate-950/75 p-3.5">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Historial de turnos
            </span>
            <div className="flex flex-wrap gap-1.5">
              {session.history.map((outcome, idx) =>
                outcome === 'hit' ? (
                  <CheckCircle2
                    key={idx}
                    className="h-4 w-4 text-emerald-400"
                  />
                ) : (
                  <XCircle key={idx} className="h-4 w-4 text-rose-400" />
                ),
              )}
            </div>
          </div>
        )}
      </div>

      {/* Acciones de Reiniciar e Inicio */}
      <div className="flex md:flex-col items-center md:items-stretch gap-2 md:pt-4 md:border-t md:border-slate-800/80">
        <button
          type="button"
          onClick={onRestart}
          aria-label="Reiniciar partida"
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-800 md:border-slate-700 bg-slate-950/80 md:bg-slate-800/80 hover:bg-slate-800 p-2.5 md:px-3.5 md:py-2.5 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
          <span className="hidden md:inline">Reiniciar partida</span>
        </button>

        <button
          type="button"
          onClick={onExitToMenu}
          className="hidden md:inline-flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 hover:bg-slate-800 px-3.5 py-2.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
        >
          <Home className="h-4 w-4" />
          <span>Cambiar modo</span>
        </button>
      </div>
    </aside>
  );
}
