import { useState } from 'react';
import {
  Check,
  ExternalLink,
  Home,
  RotateCcw,
  Share2,
  Skull,
  Trophy,
} from 'lucide-react';
import { formatShareResult } from '@/engine/gameSession';
import type { GameSessionState } from '@/types/game';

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
  const isVictory = session.status === 'won';

  const emojiTrack = session.history
    .map((item) => (item === 'hit' ? '🟩' : '🟥'))
    .join('');

  const handleShare = async () => {
    const shareText = formatShareResult(session);
    const ok = await copyTextToClipboard(shareText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-950/50 via-slate-950 to-slate-950 px-4 py-8">
      <div className="w-full max-w-2xl rounded-3xl border border-slate-800 bg-slate-900/90 p-6 sm:p-8 shadow-2xl backdrop-blur-md">
        <div className="text-center mb-6">
          <div
            className={`mx-auto mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl border ${
              isVictory
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                : 'border-rose-500/40 bg-rose-500/15 text-rose-400'
            }`}
          >
            {isVictory ? (
              <Trophy className="h-7 w-7" />
            ) : (
              <Skull className="h-7 w-7" />
            )}
          </div>

          <h2 className="text-3xl font-extrabold text-white">
            {isVictory ? '¡Victoria!' : 'Fin de la partida'}
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            {isVictory
              ? `Completaste la línea cronológica con ${session.score} aciertos.`
              : `Alcanzaste ${session.score} de ${session.targetScore} aciertos antes de agotar tus vidas.`}
          </p>
        </div>

        {/* Resumen visual y secuencia de turnos */}
        <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-center mb-6">
          <div className="flex items-center justify-center gap-6 text-sm mb-3">
            <div>
              <span className="text-slate-400 block text-xs">Puntaje</span>
              <strong className="text-xl text-white">
                {session.score} / {session.targetScore}
              </strong>
            </div>
            <div className="h-8 w-px bg-slate-800" />
            <div>
              <span className="text-slate-400 block text-xs">
                Vidas restantes
              </span>
              <strong className="text-xl text-white">
                {session.lives} / {session.maxLives}
              </strong>
            </div>
          </div>

          {emojiTrack && (
            <p
              aria-label="Secuencia de turnos"
              className="text-lg tracking-widest break-all select-all"
            >
              {emojiTrack}
            </p>
          )}
        </div>

        {/* Botones de acción principales */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" />
                ¡Copiado!
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" />
                Compartir resultado
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Jugar de nuevo
          </button>

          <button
            type="button"
            onClick={onChangeMode}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-4 py-3 text-sm font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            <Home className="h-4 w-4" />
            Cambiar modo
          </button>
        </div>

        {/* Línea de tiempo final para descubrir obras */}
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
            Línea cronológica de la ronda ({session.timeline.length} obras)
          </h3>
          <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
            {session.timeline.map((card) => (
              <div
                key={card.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="shrink-0 rounded-md bg-indigo-500/20 px-2 py-0.5 font-bold text-indigo-300">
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
                  aria-label={`Ver ficha de ${card.title}`}
                  className="shrink-0 inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300"
                >
                  <span>Ficha</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
