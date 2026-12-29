import { useEffect, useMemo, useRef, useState, type WheelEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bug,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flame,
  Heart,
  Home,
  Infinity as InfinityIcon,
  Layers,
  Play,
  RotateCcw,
  Share2,
  Skull,
  Sparkles,
  Timer,
  Trophy,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import {
  formatCountdown,
  getDailyNumber,
  msUntilNextLocalDay,
} from '@/engine/daily';
import {
  computeBestStreak,
  formatDurationLabel,
  formatShareResult,
} from '@/engine/gameSession';
import { buildBugReportUrl } from '@/services/bugReport';
import { computeDailyAccuracy } from '@/services/dailyStorage';
import type {
  AttemptedSlotBounds,
  DailyStats,
  GameSessionState,
  TurnResolution,
} from '@/types/game';
import { PosterZoomModal, type PosterZoomTarget } from './PosterZoomModal';

export interface GameOverModalProps {
  session: GameSessionState;
  /** En partida libre: rejugar. En reto diario: iniciar una partida libre del mismo modo. */
  onPlayAgain: () => void;
  onChangeMode: () => void;
  dailyStats?: DailyStats | null;
  now?: () => Date;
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
      // Continuar al fallback clásico para contextos HTTP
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

function AttemptedRangeBadge({
  bounds,
  compact = false,
}: {
  bounds: AttemptedSlotBounds;
  compact?: boolean;
}) {
  const { leftYear, rightYear } = bounds;
  const textClass = compact ? 'text-[10px]' : 'text-xs';
  const iconClass = compact ? 'h-2.5 w-2.5' : 'h-3 w-3';

  if (leftYear === undefined && rightYear !== undefined) {
    return (
      <span
        className={`inline-flex items-center gap-1 font-bold ${textClass}`}
      >
        <ArrowLeft className={`${iconClass} shrink-0`} />
        <span>{rightYear}</span>
      </span>
    );
  }

  if (leftYear !== undefined && rightYear === undefined) {
    return (
      <span
        className={`inline-flex items-center gap-1 font-bold ${textClass}`}
      >
        <span>{leftYear}</span>
        <ArrowRight className={`${iconClass} shrink-0`} />
      </span>
    );
  }

  if (leftYear !== undefined && rightYear !== undefined) {
    if (leftYear === rightYear) {
      return <span className={`font-bold ${textClass}`}>{leftYear}</span>;
    }
    return (
      <span
        className={`inline-flex items-center gap-1 font-bold ${textClass}`}
      >
        <span>{leftYear}</span>
        <ArrowRight className={`${iconClass} shrink-0 opacity-80`} />
        <span>{rightYear}</span>
      </span>
    );
  }

  return null;
}

export function GameOverModal({
  session,
  onPlayAgain,
  onChangeMode,
  dailyStats = null,
  now = () => new Date(),
}: GameOverModalProps) {
  const [copied, setCopied] = useState(false);
  const [zoomTarget, setZoomTarget] = useState<PosterZoomTarget | null>(null);

  const isVictory = session.status === 'won';
  const isDaily = session.variant === 'daily' && session.dailyDate !== null;
  const isTimed = session.variant === 'timed';
  const bestStreak = computeBestStreak(session.history);

  const turnByCardId = useMemo(() => {
    const map = new Map<string, TurnResolution>();
    for (const turn of session.turns) {
      map.set(turn.card.id, turn);
    }
    return map;
  }, [session.turns]);

  const missedTurns = useMemo(
    () => session.turns.filter((t) => !t.isCorrect),
    [session.turns],
  );

  // Por defecto enfocar el último error (el golpe fatal en derrota, o el último desliz en victoria)
  const defaultFocusedCardId = useMemo(() => {
    if (missedTurns.length > 0) {
      return missedTurns[missedTurns.length - 1].card.id;
    }
    return session.lastTurn?.card.id ?? session.anchorCardId;
  }, [missedTurns, session.anchorCardId, session.lastTurn]);

  const [focusedCardId, setFocusedCardId] = useState<string>(
    defaultFocusedCardId,
  );

  useEffect(() => {
    setFocusedCardId(defaultFocusedCardId);
  }, [defaultFocusedCardId]);

  const focusedTurn = turnByCardId.get(focusedCardId) ?? null;
  const activeErrorTurn =
    focusedTurn && !focusedTurn.isCorrect
      ? focusedTurn
      : missedTurns.length > 0
        ? missedTurns[missedTurns.length - 1]
        : null;

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const cardElementsRef = useRef<Map<string, HTMLElement>>(new Map());

  // Centrar horizontalmente en la línea la carta enfocada sin mover el scroll vertical
  useEffect(() => {
    const container = scrollContainerRef.current;
    const cardEl = cardElementsRef.current.get(focusedCardId);
    if (!container || !cardEl || typeof container.scrollTo !== 'function') {
      return;
    }

    const targetLeft =
      cardEl.offsetLeft - container.clientWidth / 2 + cardEl.clientWidth / 2;
    container.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: 'smooth',
    });
  }, [focusedCardId]);

  const scrollByOffset = (offset: number) => {
    const container = scrollContainerRef.current;
    if (container && typeof container.scrollBy === 'function') {
      container.scrollBy({ left: offset, behavior: 'smooth' });
    }
  };

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      container.scrollLeft += event.deltaY;
    }
  };

  const handleShare = async () => {
    const shareText = formatShareResult(session);
    const ok = await copyTextToClipboard(shareText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden flex flex-col justify-between bg-slate-950">
      {/* Iluminación ambiental según resultado */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          isTimed
            ? 'bg-[radial-gradient(circle_at_50%_0%,_rgba(6,182,212,0.20),_rgba(15,23,42,0)_58%)]'
            : isVictory
              ? 'bg-[radial-gradient(circle_at_50%_0%,_rgba(16,185,129,0.20),_rgba(15,23,42,0)_58%)]'
              : 'bg-[radial-gradient(circle_at_50%_0%,_rgba(244,63,94,0.20),_rgba(15,23,42,0)_58%)]'
        }`}
      />

      {/* Cabecera pulida: Resultado, Estadísticas, Turnos interactivos y Acciones */}
      <header className="relative z-10 shrink-0 w-full max-w-5xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5 pb-2 space-y-2.5 sm:space-y-3">
        <div className="rounded-3xl border border-slate-800/90 bg-slate-900/85 p-3.5 sm:p-5 shadow-2xl backdrop-blur-md">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            {/* Izquierda: Estado y métricas */}
            <div className="flex items-center justify-between sm:justify-start gap-3 sm:gap-4">
              <div className="flex items-center gap-2.5">
                <div
                  className={`inline-flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl border ${
                    isTimed
                      ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                      : isVictory
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                        : 'border-rose-500/40 bg-rose-500/15 text-rose-400'
                  }`}
                >
                  {isTimed ? (
                    <Timer className="h-5 w-5 sm:h-6 sm:w-6" />
                  ) : isVictory ? (
                    <Trophy className="h-5 w-5 sm:h-6 sm:w-6" />
                  ) : (
                    <Skull className="h-5 w-5 sm:h-6 sm:w-6" />
                  )}
                </div>

                <div>
                  <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white leading-none">
                    {isTimed
                      ? 'Tiempo terminado'
                      : isVictory
                        ? 'Victoria'
                        : 'Fin de la partida'}
                  </h2>

                  <div className="mt-1.5 flex items-center gap-3 text-xs">
                    <span
                      title="Aciertos"
                      className="inline-flex items-center gap-1 font-bold text-white"
                    >
                      <Trophy className="h-3.5 w-3.5 text-amber-400" />
                      <span>{session.score}</span>
                    </span>

                    <span
                      title="Mejor racha"
                      className="inline-flex items-center gap-1 font-bold text-white"
                    >
                      <Flame className="h-3.5 w-3.5 text-orange-400" />
                      <span>{bestStreak}</span>
                    </span>

                    {isTimed ? (
                      <span
                        title="Vidas infinitas"
                        className="inline-flex items-center gap-1 font-bold text-cyan-300"
                      >
                        <Timer className="h-3.5 w-3.5" />
                        <span>
                          {formatDurationLabel(session.timeLimitSeconds ?? 0)}
                        </span>
                        <InfinityIcon className="h-3.5 w-3.5 text-slate-400 ml-0.5" />
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        {Array.from({ length: session.maxLives }, (_, idx) => {
                          const alive = idx < session.lives;
                          return (
                            <Heart
                              key={idx}
                              className={`h-3.5 w-3.5 ${
                                alive
                                  ? 'fill-rose-500 text-rose-500'
                                  : 'fill-slate-800 text-slate-700'
                              }`}
                            />
                          );
                        })}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Derecha: Botones de acción */}
            <div className="grid grid-cols-3 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-600/20 transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5 shrink-0" />
                    <span>Compartir</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onPlayAgain}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-bold text-white shadow-lg shadow-indigo-600/20 transition-colors cursor-pointer"
              >
                {isDaily ? (
                  <>
                    <Play className="h-3.5 w-3.5 shrink-0 fill-current" />
                    <span>Libre</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                    <span>Rejugar</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onChangeMode}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
              >
                <Home className="h-3.5 w-3.5 shrink-0" />
                <span>Inicio</span>
              </button>
            </div>
          </div>

          {/* Estadísticas locales del reto diario */}
          {isDaily && session.dailyDate && (
            <div
              role="region"
              aria-label="Estadísticas del reto diario"
              className="mt-3 pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs"
            >
              <span className="inline-flex items-center gap-1.5 font-bold text-amber-200">
                <CalendarDays className="h-3.5 w-3.5 text-amber-300" />
                <span>Diario #{getDailyNumber(session.dailyDate)}</span>
              </span>

              {dailyStats && (
                <div className="flex items-center gap-3 text-slate-300">
                  <span title="Racha de días" className="inline-flex items-center gap-1">
                    <Flame className="h-3.5 w-3.5 text-orange-400" />
                    <strong className="text-white" data-testid="daily-streak">
                      {dailyStats.currentStreak}
                    </strong>
                    <span className="text-slate-500">/ {dailyStats.maxStreak}</span>
                  </span>
                  <span title="Porcentaje de aciertos" className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <strong className="text-white" data-testid="daily-accuracy">
                      {computeDailyAccuracy(dailyStats)}%
                    </strong>
                  </span>
                  <span title="Retos jugados" className="inline-flex items-center gap-1">
                    <Layers className="h-3.5 w-3.5 text-indigo-400" />
                    <strong className="text-white" data-testid="daily-played">
                      {dailyStats.played}
                    </strong>
                  </span>
                </div>
              )}

              <span className="text-slate-400">
                Próximo reto en{' '}
                <strong className="text-slate-200">
                  {formatCountdown(msUntilNextLocalDay(now()))}
                </strong>
              </span>
            </div>
          )}

          {/* Tira interactiva de turnos: pulsar cualquiera centra esa carta en la línea */}
          <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
            {session.turns.length > 0 ? (
              <div
                aria-label="Secuencia de turnos"
                className="flex flex-wrap items-center gap-1.5"
              >
                {session.turns.map((turn) => {
                  const isSelected = focusedCardId === turn.card.id;
                  return turn.isCorrect ? (
                    <button
                      key={turn.card.id}
                      type="button"
                      data-outcome="hit"
                      aria-label={`Ver turno ${turn.turnNumber} acertado ${turn.card.title}`}
                      onClick={() => setFocusedCardId(turn.card.id)}
                      className={`inline-flex items-center justify-center rounded-lg border p-1 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-500/30 border-emerald-400 text-emerald-300 scale-110'
                          : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400/85 hover:bg-emerald-500/20'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      key={turn.card.id}
                      type="button"
                      data-outcome="miss"
                      aria-label={`Ver error del turno ${turn.turnNumber} ${turn.card.title}`}
                      onClick={() => setFocusedCardId(turn.card.id)}
                      className={`inline-flex items-center justify-center rounded-lg border p-1 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-rose-500/35 border-rose-400 text-rose-200 scale-110 ring-2 ring-rose-500/30'
                          : 'bg-rose-500/15 border-rose-500/40 text-rose-400 hover:bg-rose-500/25'
                      }`}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            ) : (
              <span />
            )}

            <a
              href={buildBugReportUrl(session)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-rose-300 transition-colors shrink-0 ml-auto"
            >
              <Bug className="h-3 w-3" />
              <span>Reportar bug</span>
            </a>
          </div>
        </div>

        {/* Foco explicativo del error: compara visualmente el intento vs el año real */}
        {activeErrorTurn && (
          <div
            role="region"
            aria-label="Detalle del error"
            onClick={() => setFocusedCardId(activeErrorTurn.card.id)}
            className="rounded-2xl border border-rose-500/40 bg-rose-950/35 backdrop-blur-md px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:border-rose-400/60 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="shrink-0 inline-flex items-center justify-center rounded-xl bg-rose-500/20 p-2 text-rose-400">
                <AlertCircle className="h-4 w-4" />
              </span>

              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-white truncate">
                  {activeErrorTurn.card.title}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                  <span
                    data-error-badge="attempt"
                    className="inline-flex items-center gap-1 rounded-md bg-rose-500/20 border border-rose-500/35 px-2 py-0.5 text-rose-200"
                  >
                    <XCircle className="h-3 w-3 text-rose-400 shrink-0" />
                    <AttemptedRangeBadge
                      bounds={activeErrorTurn.attemptedBounds}
                      compact
                    />
                  </span>

                  <span
                    data-error-badge="actual"
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 border border-emerald-500/35 px-2 py-0.5 text-emerald-200"
                  >
                    <CheckCircle2 className="h-3 w-3 text-emerald-400 shrink-0" />
                    <strong className="font-extrabold text-white">
                      {activeErrorTurn.card.year}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            {missedTurns.length > 1 && (
              <div className="shrink-0 hidden sm:flex items-center gap-1">
                {missedTurns.map((errTurn, idx) => (
                  <button
                    key={errTurn.card.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFocusedCardId(errTurn.card.id);
                    }}
                    className={`rounded-lg px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                      activeErrorTurn.card.id === errTurn.card.id
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-900/80 text-rose-300 hover:bg-rose-500/25'
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </header>

      {/* Línea de tiempo horizontal final (mismo lenguaje visual que en medio del juego) */}
      <section
        aria-label="Línea cronológica final"
        className="relative z-10 w-full flex-1 min-h-0 flex flex-col justify-center pb-3 sm:pb-5 overflow-hidden"
      >
        <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 mb-1.5 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800/90 bg-slate-900/75 px-2.5 py-1 text-xs font-bold text-slate-300">
            <Layers className="h-3.5 w-3.5 text-indigo-400" />
            <span>{session.timeline.length}</span>
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollByOffset(-300)}
              aria-label="Desplazar línea final a la izquierda"
              className="rounded-lg border border-slate-800 bg-slate-900/80 hover:bg-slate-800 p-1.5 text-slate-300 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollByOffset(300)}
              aria-label="Desplazar línea final a la derecha"
              className="rounded-lg border border-slate-800 bg-slate-900/80 hover:bg-slate-800 p-1.5 text-slate-300 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={scrollContainerRef}
          onWheel={handleWheel}
          className="no-scrollbar w-full overflow-x-auto overflow-y-hidden px-4 sm:px-8 py-2.5"
        >
          <div className="inline-flex items-center gap-3 sm:gap-4 min-w-full justify-start sm:justify-center">
            {session.timeline.map((card) => {
              const turn = turnByCardId.get(card.id);
              const isAnchor = card.id === session.anchorCardId;
              const isMiss = turn ? !turn.isCorrect : false;
              const isFocused = card.id === focusedCardId;

              const borderClass = isMiss
                ? isFocused
                  ? 'border-rose-400 ring-4 ring-rose-500/45 scale-[1.03]'
                  : 'border-rose-500/75 ring-1 ring-rose-500/30'
                : isAnchor
                  ? isFocused
                    ? 'border-indigo-400 ring-4 ring-indigo-500/35 scale-[1.02]'
                    : 'border-indigo-500/50'
                  : isFocused
                    ? 'border-emerald-400 ring-4 ring-emerald-500/40 scale-[1.03]'
                    : 'border-emerald-500/60';

              const badgeClass = isMiss
                ? 'bg-rose-500 text-white'
                : isAnchor
                  ? 'bg-indigo-500 text-white'
                  : 'bg-emerald-500 text-slate-950';

              return (
                <article
                  key={card.id}
                  ref={(el) => {
                    if (el) {
                      cardElementsRef.current.set(card.id, el);
                    } else {
                      cardElementsRef.current.delete(card.id);
                    }
                  }}
                  onClick={() => setFocusedCardId(card.id)}
                  data-testid={`final-card-${card.id}`}
                  data-card-state={
                    isMiss ? 'miss' : isAnchor ? 'anchor' : 'hit'
                  }
                  className={`group shrink-0 h-[34dvh] sm:h-[40dvh] max-h-64 min-h-40 aspect-[2/3] rounded-2xl border-2 bg-slate-900 shadow-2xl overflow-hidden flex flex-col justify-between relative transition-all duration-300 cursor-pointer ${borderClass}`}
                >
                  <img
                    src={card.posterUrl}
                    alt={card.title}
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover"
                  />

                  {/* Insignia superior de año + estado + acciones discretas */}
                  <div className="relative z-10 p-1.5 flex items-start justify-between gap-1">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-extrabold shadow-md ${badgeClass}`}
                    >
                      {isMiss ? (
                        <XCircle className="h-3 w-3 shrink-0" />
                      ) : isAnchor ? (
                        <Sparkles className="h-3 w-3 shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                      )}
                      <span>{card.year}</span>
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setZoomTarget({
                            posterUrl: card.posterUrl,
                            title: card.title,
                            year: card.year,
                          });
                        }}
                        aria-label={`Ver póster de ${card.title}`}
                        className="rounded-full bg-slate-950/70 hover:bg-indigo-600 p-1.5 text-slate-200 hover:text-white opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 backdrop-blur-sm shadow-md transition-all cursor-pointer"
                      >
                        <ZoomIn className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                      </button>

                      <a
                        href={card.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Abrir ficha externa de ${card.title}`}
                        className="rounded-full bg-slate-950/70 hover:bg-indigo-600 p-1.5 text-slate-200 hover:text-white opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 backdrop-blur-sm shadow-md transition-all"
                      >
                        <ExternalLink className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                      </a>
                    </div>
                  </div>

                  {/* Pie de la carta: si fue error, muestra dónde intentó ubicarla */}
                  <div className="relative z-10 bg-gradient-to-t from-slate-950 via-slate-950/90 to-transparent pt-6 pb-2 px-2 text-center space-y-1">
                    {isMiss && turn && (
                      <div className="inline-flex items-center gap-1 rounded-md bg-rose-500/25 border border-rose-500/45 px-1.5 py-0.5 text-rose-200 mx-auto">
                        <XCircle className="h-2.5 w-2.5 text-rose-400 shrink-0" />
                        <AttemptedRangeBadge
                          bounds={turn.attemptedBounds}
                          compact
                        />
                      </div>
                    )}

                    <h3
                      title={card.title}
                      className="text-[11px] sm:text-xs font-semibold text-slate-100 line-clamp-2 leading-tight"
                    >
                      {card.title}
                    </h3>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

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
