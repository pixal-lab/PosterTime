import { Film, Heart, Home, RotateCcw, Tv } from 'lucide-react';
import type { GameSessionState } from '@/types/game';

export interface GameHudProps {
  session: GameSessionState;
  onRestart: () => void;
  onExitToMenu: () => void;
}

export function GameHud({ session, onRestart, onExitToMenu }: GameHudProps) {
  const modeIcon =
    session.mode === 'movies' ? (
      <Film className="h-4 w-4 text-indigo-400" />
    ) : (
      <Tv className="h-4 w-4 text-indigo-400" />
    );

  const modeName = session.mode === 'movies' ? 'Películas' : 'Anime TV';
  const diffName = session.difficulty === 'popular' ? 'Populares' : 'Todo';

  return (
    <header className="w-full border-b border-slate-800/80 bg-slate-900/85 backdrop-blur-md sticky top-0 z-20">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
        {/* Izquierda: Volver + Modo */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExitToMenu}
            aria-label="Volver al menú principal"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 hover:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
          >
            <Home className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Inicio</span>
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800/90 bg-slate-950/50 px-2.5 py-1.5 text-xs text-slate-300">
            {modeIcon}
            <span className="font-semibold text-white">{modeName}</span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-400">{diffName}</span>
          </div>
        </div>

        {/* Centro: Vidas y Puntaje */}
        <div className="flex items-center gap-3 sm:gap-5">
          <div
            aria-label={`Vidas restantes: ${session.lives} de ${session.maxLives}`}
            className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5"
          >
            {Array.from({ length: session.maxLives }, (_, idx) => {
              const alive = idx < session.lives;
              return (
                <Heart
                  key={idx}
                  className={`h-4 w-4 transition-all duration-300 ${
                    alive
                      ? 'fill-rose-500 text-rose-500 scale-100'
                      : 'fill-slate-800 text-slate-700 scale-90'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs sm:text-sm">
            <span className="text-slate-300">Aciertos:</span>
            <strong className="text-white font-bold">
              {session.score} / {session.targetScore}
            </strong>
          </div>
        </div>

        {/* Derecha: Reinicio rápido */}
        <button
          type="button"
          onClick={onRestart}
          aria-label="Reiniciar partida"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Reiniciar</span>
        </button>
      </div>
    </header>
  );
}
