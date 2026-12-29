import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ExternalLink,
  Flame,
  Heart,
  Home,
  RotateCcw,
  Share2,
  Skull,
  Trophy,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { computeBestStreak, formatShareResult } from '@/engine/gameSession';
import type { GameSessionState } from '@/types/game';
import { PosterZoomModal, type PosterZoomTarget } from './PosterZoomModal';

export interface GameOverModalProps {
  session: GameSessionState;
  onPlayAgain: () => void;
  onChangeMode: () => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Continuar al fallback clásico para contextos HTTP como http://postertime.pahumada.cl/
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function GameOverModal({
  session,
  onPlayAgain,
  onChangeMode,
}: GameOverModalProps) {
  const [copied, setCopied] = useState(false);
  const [zoomTarget, setZoomTarget] = useState<PosterZoomTarget | null>(null);

  const isVictory = session.status === 'won';
  const bestStreak = computeBestStreak(session.history);

  const handleShare = async () => {
    const shareText = formatShareResult(session);
    const ok = await copyTextToClipboard(shareText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex items-center justify-center bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-950/50 via-slate-950 to-slate-950 p-3 sm:p-6">
      <div className="w-full max-w-xl max-h-full flex flex-col rounded-3xl border border-slate-800 bg-slate-900/90 p-5 sm:p-6 shadow-2xl backdrop-blur-md overflow-hidden">
        {/* Encabezado directo y visual */}
        <div className="shrink-0 text-center mb-4">
          <div
            className={`mx-auto mb-2 inline-flex h-12 w-12 items-center justify-center rounded-2xl border ${
              isVictory
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                : 'border-rose-500/40 bg-rose-500/15 text-rose-400'
            }`}
          >
            {isVictory ? (
              <Trophy className="h-6 w-6" />
            ) : (
              <Skull className="h-6 w-6" />
            )}
          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-white">
            {isVictory ? 'Victoria' : 'Fin de la partida'}
          </h2>
        </div>

        {/* Estadísticas visuales con iconos */}
        <div className="shrink-0 rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 mb-4 space-y-3">
          <div className="flex items-center justify-center gap-5 sm:gap-7">
            <div
              title="Aciertos"
              className="inline-flex items-center gap-1.5 text-white"
            >
              <Trophy className="h-4 w-4 text-amber-400" />
              <strong className="text-lg font-black">{session.score}</strong>
            </div>

            <div className="h-5 w-px bg-slate-800" />

            <div
              title="Mejor racha"
              className="inline-flex items-center gap-1.5 text-white"
            >
              <Flame className="h-4 w-4 text-orange-400" />
              <strong className="text-lg font-black">{bestStreak}</strong>
            </div>

            <div className="h-5 w-px bg-slate-800" />

            <div className="inline-flex items-center gap-1">
              {Array.from({ length: session.maxLives }, (_, idx) => {
                const alive = idx < session.lives;
                return (
                  <Heart
                    key={idx}
                    className={`h-4 w-4 ${
                      alive
                        ? 'fill-rose-500 text-rose-500'
                        : 'fill-slate-800 text-slate-700'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {session.history.length > 0 && (
            <div
              aria-label="Secuencia de turnos"
              className="flex flex-wrap items-center justify-center gap-1.5"
            >
              {session.history.map((item, idx) =>
                item === 'hit' ? (
                  <span
                    key={idx}
                    data-outcome="hit"
                    aria-label="Turno acertado"
                    className="inline-flex items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-500/40 p-1 text-emerald-400"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </span>
                ) : (
                  <span
                    key={idx}
                    data-outcome="miss"
                    aria-label="Turno fallado"
                    className="inline-flex items-center justify-center rounded-lg bg-rose-500/15 border border-rose-500/40 p-1 text-rose-400"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                  </span>
                ),
              )}
            </div>
          )}
        </div>

        {/* Botones de acción de 1 palabra */}
        <div className="shrink-0 grid grid-cols-3 gap-2 mb-4">
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-2.5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-emerald-600/20 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 shrink-0" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4 shrink-0" />
                <span>Compartir</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3 py-2.5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-indigo-600/20 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span>Rejugar</span>
          </button>

          <button
            type="button"
            onClick={onChangeMode}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            <Home className="h-4 w-4 shrink-0" />
            <span>Inicio</span>
          </button>
        </div>

        {/* Mini galería cronológica de la ronda con inspección de póster */}
        <div className="no-scrollbar flex-1 min-h-0 overflow-y-auto space-y-1.5">
          {session.timeline.map((card) => (
            <div
              key={card.id}
              className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5 text-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    setZoomTarget({
                      posterUrl: card.posterUrl,
                      title: card.title,
                      year: card.year,
                    })
                  }
                  aria-label={`Ver póster de ${card.title}`}
                  className="group relative h-10 w-7 shrink-0 rounded-md overflow-hidden border border-slate-700 cursor-pointer"
                >
                  <img
                    src={card.posterUrl}
                    alt={card.title}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute inset-0 bg-slate-950/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <ZoomIn className="h-3 w-3 text-white" />
                  </span>
                </button>

                <span className="shrink-0 rounded-md bg-indigo-500/20 px-1.5 py-0.5 font-bold text-indigo-300">
                  {card.year}
                </span>
                <span className="font-medium text-slate-200 truncate">
                  {card.title}
                </span>
              </div>

              <a
                href={card.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir ficha externa de ${card.title}`}
                className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:text-indigo-300 hover:bg-slate-800/70 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ))}
        </div>
      </div>

      {zoomTarget && (
        <PosterZoomModal
          posterUrl={zoomTarget.posterUrl}
          title={zoomTarget.title}
          year={zoomTarget.year}
          onClose={() => setZoomTarget(null)}
        />
      )}
    </div>
  );
}
