import { useEffect, useRef } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { TurnResolution } from '@/types/game';
import type { MediaCard } from '@/types/media';

interface TimelineSlotProps {
  index: number;
  hintLabel: string;
  onSelect: (index: number) => void;
}

function TimelineSlot({ index, hintLabel, onSelect }: TimelineSlotProps) {
  const { isOver, setNodeRef } = useDroppable({
    id: `timeline-slot-${index}`,
    data: { index },
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      data-testid={`timeline-slot-${index}`}
      aria-label={`Colocar aquí (${hintLabel})`}
      onClick={() => onSelect(index)}
      className={`shrink-0 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed transition-all cursor-pointer select-none ${
        isOver
          ? 'w-28 sm:w-32 h-52 sm:h-60 border-indigo-400 bg-indigo-500/25 text-white scale-105 shadow-lg shadow-indigo-500/20'
          : 'w-16 sm:w-20 h-48 sm:h-56 border-slate-700/80 bg-slate-900/40 hover:border-indigo-400/80 hover:bg-indigo-500/10 text-slate-400 hover:text-indigo-200'
      }`}
    >
      <span className="rounded-full bg-indigo-500/20 p-1.5 mb-1.5">
        <Plus className="h-4 w-4 text-indigo-300" />
      </span>
      <span className="text-xs font-bold tracking-tight">+ Aquí</span>
      <span className="mt-1 px-1.5 text-[10px] leading-tight text-slate-400 text-center line-clamp-2">
        {hintLabel}
      </span>
    </button>
  );
}

export interface TimelineTrackProps {
  timeline: readonly MediaCard[];
  lastTurn: TurnResolution | null;
  onPlaceAt: (index: number) => void;
}

function buildSlotHint(timeline: readonly MediaCard[], index: number): string {
  if (timeline.length === 0) return 'Inicio';
  if (index === 0) return `≤ ${timeline[0].year}`;
  if (index === timeline.length) {
    return `≥ ${timeline[timeline.length - 1].year}`;
  }
  const leftYear = timeline[index - 1].year;
  const rightYear = timeline[index].year;
  return leftYear === rightYear
    ? `${leftYear}`
    : `${leftYear} – ${rightYear}`;
}

export function TimelineTrack({
  timeline,
  lastTurn,
  onPlaceAt,
}: TimelineTrackProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const lastPlacedCardRef = useRef<HTMLDivElement | null>(null);

  const lastPlacedId = lastTurn?.card.id ?? null;

  useEffect(() => {
    const el = lastPlacedCardRef.current;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [lastPlacedId]);

  const scrollByOffset = (offset: number) => {
    const container = scrollContainerRef.current;
    if (container && typeof container.scrollBy === 'function') {
      container.scrollBy({ left: offset, behavior: 'smooth' });
    }
  };

  return (
    <section
      aria-label="Línea de tiempo"
      className="relative w-full flex-1 flex flex-col justify-center py-3"
    >
      <div className="max-w-6xl w-full mx-auto px-3 sm:px-6 mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Línea de Tiempo ({timeline.length}{' '}
          {timeline.length === 1 ? 'carta en mesa' : 'cartas en mesa'})
        </span>

        <div className="hidden sm:flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scrollByOffset(-320)}
            aria-label="Desplazar línea a la izquierda"
            className="rounded-lg border border-slate-800 bg-slate-900/80 hover:bg-slate-800 p-1.5 text-slate-300 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByOffset(320)}
            aria-label="Desplazar línea a la derecha"
            className="rounded-lg border border-slate-800 bg-slate-900/80 hover:bg-slate-800 p-1.5 text-slate-300 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        ref={scrollContainerRef}
        className="timeline-scroll w-full overflow-x-auto px-4 sm:px-8 py-4"
      >
        <div className="inline-flex items-center gap-2.5 sm:gap-3 min-w-full justify-start sm:justify-center">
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
              <div key={card.id} className="inline-flex items-center gap-2.5 sm:gap-3 shrink-0">
                <TimelineSlot
                  index={idx}
                  hintLabel={buildSlotHint(timeline, idx)}
                  onSelect={onPlaceAt}
                />

                <article
                  ref={isLastPlaced ? lastPlacedCardRef : null}
                  data-testid={`timeline-card-${card.id}`}
                  data-year={card.year}
                  className={`shrink-0 w-32 sm:w-36 rounded-2xl border-2 bg-slate-900/95 shadow-xl overflow-hidden flex flex-col ${highlightStyle}`}
                >
                  <div className="relative aspect-[2/3] w-full bg-slate-950 overflow-hidden">
                    <img
                      src={card.posterUrl}
                      alt={card.title}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                    <span
                      className={`absolute top-2 left-2 rounded-lg px-2 py-0.5 text-xs font-extrabold shadow-md ${badgeStyle}`}
                    >
                      {card.year}
                    </span>
                  </div>

                  <div className="p-2 text-center bg-slate-900">
                    <h3
                      title={card.title}
                      className="text-xs font-semibold text-slate-100 line-clamp-2 leading-snug min-h-[2rem]"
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
            hintLabel={buildSlotHint(timeline, timeline.length)}
            onSelect={onPlaceAt}
          />
        </div>
      </div>
    </section>
  );
}
