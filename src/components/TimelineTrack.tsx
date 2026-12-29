import { useEffect, useRef, type WheelEvent } from 'react';
import { useDroppable } from '@dnd-kit/core';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
} from 'lucide-react';
import type { TurnResolution } from '@/types/game';
import type { MediaCard } from '@/types/media';

interface SlotRangeMeta {
  ariaText: string;
  kind: 'start' | 'before' | 'after' | 'between' | 'same';
  leftYear?: number;
  rightYear?: number;
}

function getSlotRangeMeta(
  timeline: readonly MediaCard[],
  index: number,
): SlotRangeMeta {
  if (timeline.length === 0) {
    return { ariaText: 'Inicio', kind: 'start' };
  }
  if (index === 0) {
    const rightYear = timeline[0].year;
    return {
      ariaText: `Antes o igual a ${rightYear}`,
      kind: 'before',
      rightYear,
    };
  }
  if (index === timeline.length) {
    const leftYear = timeline[timeline.length - 1].year;
    return {
      ariaText: `Después o igual a ${leftYear}`,
      kind: 'after',
      leftYear,
    };
  }
  const leftYear = timeline[index - 1].year;
  const rightYear = timeline[index].year;
  if (leftYear === rightYear) {
    return {
      ariaText: `Año ${leftYear}`,
      kind: 'same',
      leftYear,
    };
  }
  return {
    ariaText: `Entre ${leftYear} y ${rightYear}`,
    kind: 'between',
    leftYear,
    rightYear,
  };
}

interface TimelineSlotProps {
  index: number;
  meta: SlotRangeMeta;
  onSelect: (index: number) => void;
}

function TimelineSlot({ index, meta, onSelect }: TimelineSlotProps) {
  const { isOver, setNodeRef } = useDroppable({
    id: `timeline-slot-${index}`,
    data: { index },
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      data-testid={`timeline-slot-${index}`}
      aria-label={`Colocar aquí (${meta.ariaText})`}
      onClick={() => onSelect(index)}
      className={`shrink-0 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed transition-all cursor-pointer select-none ${
        isOver
          ? 'w-24 sm:w-28 h-[31dvh] sm:h-[34dvh] max-h-56 min-h-36 border-indigo-400 bg-indigo-500/25 text-white scale-105 shadow-lg shadow-indigo-500/20'
          : 'w-14 sm:w-18 h-[29dvh] sm:h-[32dvh] max-h-52 min-h-32 border-slate-700/80 bg-slate-900/40 hover:border-indigo-400/80 hover:bg-indigo-500/10 text-slate-400 hover:text-indigo-200'
      }`}
    >
      <span className="rounded-full bg-indigo-500/20 p-1.5 mb-1">
        <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-indigo-300" />
      </span>
      <span className="text-[11px] sm:text-xs font-bold tracking-tight">
        Aquí
      </span>

      <span className="mt-1.5 px-1 flex flex-col items-center gap-0.5 text-[10px] leading-none text-slate-400">
        {meta.kind === 'before' && (
          <span className="inline-flex items-center gap-0.5">
            <ArrowLeft className="h-2.5 w-2.5 text-indigo-400 shrink-0" />
            <span>{meta.rightYear}</span>
          </span>
        )}
        {meta.kind === 'after' && (
          <span className="inline-flex items-center gap-0.5">
            <span>{meta.leftYear}</span>
            <ArrowRight className="h-2.5 w-2.5 text-indigo-400 shrink-0" />
          </span>
        )}
        {meta.kind === 'same' && <span>{meta.leftYear}</span>}
        {meta.kind === 'between' && (
          <>
            <span>{meta.leftYear}</span>
            <ArrowRight className="h-2.5 w-2.5 text-indigo-400" />
            <span>{meta.rightYear}</span>
          </>
        )}
      </span>
    </button>
  );
}

export interface TimelineTrackProps {
  timeline: readonly MediaCard[];
  lastTurn: TurnResolution | null;
  onPlaceAt: (index: number) => void;
}

export function TimelineTrack({
  timeline,
  lastTurn,
  onPlaceAt,
}: TimelineTrackProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const lastPlacedCardRef = useRef<HTMLElement | null>(null);

  const lastPlacedId = lastTurn?.card.id ?? null;

  // Desplazar únicamente el contenedor horizontal (nunca scrollIntoView global,
  // evitando desplazamientos verticales involuntarios en navegadores móviles).
  useEffect(() => {
    const container = scrollContainerRef.current;
    const cardEl = lastPlacedCardRef.current;
    if (!container || !cardEl || typeof container.scrollTo !== 'function') {
      return;
    }

    const targetLeft =
      cardEl.offsetLeft - container.clientWidth / 2 + cardEl.clientWidth / 2;
    container.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: 'smooth',
    });
  }, [lastPlacedId]);

  const scrollByOffset = (offset: number) => {
    const container = scrollContainerRef.current;
    if (container && typeof container.scrollBy === 'function') {
      container.scrollBy({ left: offset, behavior: 'smooth' });
    }
  };

  // Permitir desplazar horizontalmente con la rueda del ratón en escritorio sin barra visible
  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      container.scrollLeft += event.deltaY;
    }
  };

  return (
    <section
      aria-label="Línea de tiempo"
      className="relative w-full flex-1 min-h-0 flex flex-col justify-center py-1 sm:py-2 overflow-hidden"
    >
      <div className="w-full px-3 sm:px-6 mb-1 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-400">
          <Clock className="h-3.5 w-3.5 text-indigo-400" />
          Línea de Tiempo con {timeline.length}{' '}
          {timeline.length === 1 ? 'carta en mesa' : 'cartas en mesa'}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scrollByOffset(-280)}
            aria-label="Desplazar línea a la izquierda"
            className="rounded-lg border border-slate-800 bg-slate-900/80 hover:bg-slate-800 p-1.5 text-slate-300 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByOffset(280)}
            aria-label="Desplazar línea a la derecha"
            className="rounded-lg border border-slate-800 bg-slate-900/80 hover:bg-slate-800 p-1.5 text-slate-300 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        ref={scrollContainerRef}
        onWheel={handleWheel}
        className="no-scrollbar w-full overflow-x-auto overflow-y-hidden px-3 sm:px-6 py-2"
      >
        <div className="inline-flex items-center gap-2 sm:gap-3 min-w-full justify-start sm:justify-center">
          {timeline.map((card, idx) => {
            const isLastPlaced = card.id === lastPlacedId;
            const highlightStyle = isLastPlaced
              ? lastTurn?.isCorrect
                ? 'border-emerald-400 ring-2 ring-emerald-500/40 animate-card-flip'
                : 'border-rose-400 ring-2 ring-rose-500/40 animate-card-flip'
              : 'border-slate-700/90';

            const badgeStyle = isLastPlaced
              ? lastTurn?.isCorrect
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-rose-500 text-white'
              : 'bg-indigo-500 text-white';

            return (
              <div
                key={card.id}
                className="inline-flex items-center gap-2 sm:gap-3 shrink-0"
              >
                <TimelineSlot
                  index={idx}
                  meta={getSlotRangeMeta(timeline, idx)}
                  onSelect={onPlaceAt}
                />

                <article
                  ref={isLastPlaced ? lastPlacedCardRef : null}
                  data-testid={`timeline-card-${card.id}`}
                  data-year={card.year}
                  className={`shrink-0 h-[31dvh] sm:h-[34dvh] max-h-56 min-h-36 aspect-[2/3] rounded-2xl border-2 bg-slate-900/95 shadow-xl overflow-hidden flex flex-col justify-between relative ${highlightStyle}`}
                >
                  <img
                    src={card.posterUrl}
                    alt={card.title}
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover"
                  />

                  <div className="relative z-10 p-1.5 flex justify-start">
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[11px] sm:text-xs font-extrabold shadow-md ${badgeStyle}`}
                    >
                      {card.year}
                    </span>
                  </div>

                  <div className="relative z-10 bg-gradient-to-t from-slate-950 via-slate-950/85 to-transparent pt-5 pb-1.5 px-2 text-center">
                    <h3
                      title={card.title}
                      className="text-[11px] sm:text-xs font-semibold text-slate-100 line-clamp-2 leading-tight"
                    >
                      {card.title}
                    </h3>
                  </div>
                </article>
              </div>
            );
          })}

          <TimelineSlot
            index={timeline.length}
            meta={getSlotRangeMeta(timeline, timeline.length)}
            onSelect={onPlaceAt}
          />
        </div>
      </div>
    </section>
  );
}
