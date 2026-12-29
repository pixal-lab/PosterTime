import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { CheckCircle2, XCircle, ZoomIn } from 'lucide-react';
import type { TurnResolution } from '@/types/game';
import type { MediaCard } from '@/types/media';

export const MYSTERY_CARD_DRAG_ID = 'mystery-card-current';

export interface MysteryCardProps {
  card: MediaCard;
  lastTurn: TurnResolution | null;
  onOpenZoom: () => void;
  onBrokenPoster: () => void;
}

export function MysteryCard({
  card,
  lastTurn,
  onOpenZoom,
  onBrokenPoster,
}: MysteryCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: MYSTERY_CARD_DRAG_ID,
    });

  const dragStyle = transform
    ? {
        transform: CSS.Translate.toString(transform),
      }
    : undefined;

  return (
    <section
      aria-label="Zona de carta actual"
      className="shrink-0 w-full max-w-4xl mx-auto px-3 pt-2.5 sm:pt-4 pb-1 flex flex-col items-center"
    >
      {/* Chip visual compacto del último turno (icono + título + insignia de año) */}
      <div className="min-h-7 mb-1.5 flex items-center justify-center">
        {lastTurn && (
          <div
            role="status"
            aria-label="Resultado del último turno"
            data-turn-result={lastTurn.isCorrect ? 'hit' : 'miss'}
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold shadow-md transition-all ${
              lastTurn.isCorrect
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-100'
                : 'border-rose-500/40 bg-rose-500/15 text-rose-100'
            }`}
          >
            {lastTurn.isCorrect ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
            )}
            <span className="truncate max-w-[60vw] sm:max-w-xs">
              {lastTurn.card.title}
            </span>
            <span
              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-extrabold ${
                lastTurn.isCorrect
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-rose-500 text-white'
              }`}
            >
              {lastTurn.card.year}
            </span>
          </div>
        )}
      </div>

      <div className="relative flex flex-col items-center">
        <div
          ref={setNodeRef}
          style={dragStyle}
          {...listeners}
          {...attributes}
          className={`group relative h-[28dvh] sm:h-[33dvh] max-h-56 min-h-32 aspect-[2/3] rounded-2xl border-2 border-indigo-400/70 bg-slate-900 shadow-2xl shadow-indigo-950/70 overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing transition-opacity ${
            isDragging ? 'opacity-40' : 'opacity-100'
          }`}
        >
          <img
            src={card.posterUrl}
            alt="Póster misterioso actual"
            draggable={false}
            onError={onBrokenPoster}
            className="h-full w-full object-cover pointer-events-none"
          />
        </div>

        {/* Botón discreto de zoom */}
        <button
          type="button"
          onClick={onOpenZoom}
          aria-label="Ampliar póster"
          className="absolute top-2 right-2 z-10 inline-flex items-center justify-center rounded-full bg-slate-950/70 hover:bg-indigo-600 p-2 text-slate-200 hover:text-white backdrop-blur-sm shadow-lg transition-colors cursor-pointer"
        >
          <ZoomIn className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </button>
      </div>
    </section>
  );
}
