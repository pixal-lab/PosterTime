import {
  CalendarDays,
  CheckCircle2,
  Film,
  Flame,
  Heart,
  Home,
  Layers,
  RotateCcw,
  Trophy,
  Tv,
  XCircle,
} from 'lucide-react';
import { getDailyNumber } from '@/engine/daily';
import type { GameSessionState } from '@/types/game';

export interface GameHudProps {
  session: GameSessionState;
  onRestart: () => void;
  onExitToMenu: () => void;
}

const HUD_ACTION_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-950/80 md:bg-slate-950/70 hover:bg-slate-800 hover:border-slate-700 p-2.5 md:px-3.5 md:py-2.5 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer';

export function GameHud({ session, onRestart, onExitToMenu }: GameHudProps) {
  const ModeIcon = session.mode === 'movies' ? Film : Tv;
  const DiffIcon = session.difficulty === 'popular' ? Flame : Layers;

  const modeName = session.mode === 'movies' ? 'Películas' : 'Anime';
  const diffName = session.difficulty === 'popular' ? 'Populares' : 'Todo';
  const isDaily = session.variant === 'daily' && session.dailyDate !== null;

  return (
    <aside
      aria-label="Panel de estado de la partida"
      className="order-2 md:order-1 shrink-0 w-full md:w-52 lg:w-56 md:h-full border-t md:border-t-0 md:border-r border-slate-800/85 bg-slate-900/95 backdrop-blur-md z-20 flex flex-row md:flex-col items-center md:items-stretch justify-between gap-2 px-3 py-2 md:p-4"
    >
      {/* Marca e insignia visual de modo (escritorio: arriba) */}
      <div className="hidden md:order-1 md:flex md:flex-col gap-2.5">
        <p className="text-lg font-black tracking-tight text-white">
          Poster<span className="text-indigo-400">Time</span>
        </p>
        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs font-semibold text-slate-200">
            <ModeIcon className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
            <span>{modeName}</span>
          </span>
          <span
            title={diffName}
            className="inline-flex items-center justify-center rounded-xl border border-slate-800 bg-slate-950/70 p-1.5 text-amber-400"
          >
            <DiffIcon className="h-3.5 w-3.5" />
          </span>
        </div>
        {isDaily && session.dailyDate && (
          <span className="inline-flex items-center gap-1.5 w-fit rounded-xl border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 text-xs font-bold text-amber-200">
            <CalendarDays className="h-3.5 w-3.5 shrink-0" />
            <span>Diario #{getDailyNumber(session.dailyDate)}</span>
          </span>
        )}
      </div>

      {/* Botón único de Inicio: izquierda en móvil, abajo en escritorio */}
      <button
        type="button"
        onClick={onExitToMenu}
        aria-label="Inicio"
        className={`order-1 md:order-4 ${HUD_ACTION_BUTTON_CLASS}`}
      >
        <Home className="h-4 w-4 shrink-0" />
        <span className="hidden md:inline">Inicio</span>
      </button>

      {/* Bloque central minimalista: Corazones + Progreso visual + Racha de iconos */}
      <div className="order-2 md:order-2 flex flex-row md:flex-col items-center md:items-stretch gap-2.5 md:gap-3 md:my-auto">
        <div
          aria-label={`Vidas restantes: ${session.lives} de ${session.maxLives}`}
          className="rounded-xl md:rounded-2xl border border-slate-800 bg-slate-950/75 px-2.5 py-1.5 md:p-3 flex items-center justify-center gap-1.5"
        >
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
        </div>

        <div
          aria-label={`Aciertos: ${session.score} de ${session.targetScore}`}
          className="rounded-xl md:rounded-2xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 md:p-3"
        >
          <div className="flex items-center justify-center md:justify-between gap-2">
            <div className="inline-flex items-center gap-1.5">
              <Trophy className="h-3.5 w-3.5 md:h-4 md:w-4 text-amber-400 shrink-0" />
              <strong className="text-sm md:text-xl font-black text-white leading-none">
                {session.score}
              </strong>
            </div>
            <span className="text-[11px] font-semibold text-indigo-300/80">
              {session.targetScore}
            </span>
          </div>

          <div className="hidden md:grid grid-cols-10 gap-1 mt-2.5">
            {Array.from({ length: session.targetScore }, (_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-colors ${
                  idx < session.score ? 'bg-indigo-400' : 'bg-slate-800'
                }`}
              />
            ))}
          </div>
        </div>

        {session.history.length > 0 && (
          <div className="hidden md:flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-slate-800 bg-slate-950/75 p-2.5">
            {session.history.map((outcome, idx) =>
              outcome === 'hit' ? (
                <CheckCircle2 key={idx} className="h-4 w-4 text-emerald-400" />
              ) : (
                <XCircle key={idx} className="h-4 w-4 text-rose-400" />
              ),
            )}
          </div>
        )}
      </div>

      {/* Botón único de Reiniciar: derecha en móvil, sobre Inicio en escritorio.
          En el reto diario no se puede reiniciar (habría ventaja al conocer las cartas). */}
      {isDaily ? (
        <span
          aria-label="Reto diario"
          className="order-3 md:hidden inline-flex items-center justify-center rounded-xl border border-amber-400/40 bg-amber-400/10 p-2.5 text-amber-300"
        >
          <CalendarDays className="h-4 w-4" />
        </span>
      ) : (
        <button
          type="button"
          onClick={onRestart}
          aria-label="Reiniciar"
          className={`order-3 md:order-3 ${HUD_ACTION_BUTTON_CLASS}`}
        >
          <RotateCcw className="h-4 w-4 shrink-0" />
          <span className="hidden md:inline">Reiniciar</span>
        </button>
      )}
    </aside>
  );
}
