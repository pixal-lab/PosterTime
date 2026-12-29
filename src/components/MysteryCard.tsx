import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import {
  Calendar,
  CheckCircle2,
  GripVertical,
  Plus,
  XCircle,
  ZoomIn,
} from 'lucide-react';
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
      {/* Banner compacto de retroalimentación de la jugada previa */}
      <div className="min-h-7 mb-1.5 flex items-center justify-center">
        {lastTurn && (
          <div
            role="status"
            aria-label="Resultado del último turno"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] sm:text-xs font-medium shadow-md transition-all ${
              lastTurn.isCorrect
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
            }`}
          >
            {lastTurn.isCorrect ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span className="truncate max-w-[78vw] sm:max-w-md">
                  Acierto con <strong>{lastTurn.card.title}</strong> del año{' '}
                  <strong>{lastTurn.card.year}</strong>
                </span>
              </>
            ) : (
              <>
                <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                <span className="truncate max-w-[78vw] sm:max-w-md">
                  Fallo con <strong>{lastTurn.card.title}</strong> del año{' '}
                  <strong>{lastTurn.card.year}</strong> reubicada en su lugar
                </span>
              </>
            )}
          </div>
        )}
      </div>

      <div className="relative flex flex-col items-center">
        <div
          ref={setNodeRef}
          style={dragStyle}
          {...listeners}
          {...attributes}
          className={`group relative h-[25dvh] sm:h-[30dvh] max-h-52 min-h-28 aspect-[2/3] rounded-2xl border-2 border-indigo-400/60 bg-slate-900 shadow-2xl shadow-indigo-950/60 overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing transition-opacity ${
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

          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent px-2 py-1.5 flex items-center justify-center gap-1">
            <GripVertical className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
            <Calendar className="h-3 w-3 text-indigo-300 shrink-0" />
            <span className="text-[10px] sm:text-[11px] font-semibold text-indigo-100 truncate">
              Ubica su estreno
            </span>
          </div>
        </div>

        {/* Botón independiente de zoom */}
        <button
          type="button"
          onClick={onOpenZoom}
          aria-label="Ampliar póster"
          className="absolute -top-2 -right-3 z-10 inline-flex items-center justify-center rounded-full border border-slate-700 bg-slate-900/95 hover:bg-indigo-600 p-2 text-slate-200 hover:text-white shadow-lg transition-colors cursor-pointer"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-1.5 inline-flex flex-wrap items-center justify-center gap-1 text-[11px] sm:text-xs text-slate-400 text-center">
        <span>Arrastra el póster o pulsa</span>
        <span className="inline-flex items-center gap-0.5 rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-indigo-300 font-semibold">
          <Plus className="h-3 w-3" />
          Aquí
        </span>
      </p>
    </section>
  );
}
