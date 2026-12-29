import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { CheckCircle2, GripVertical, XCircle, ZoomIn } from 'lucide-react';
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
      className="w-full max-w-4xl mx-auto px-4 pt-4 pb-2 flex flex-col items-center"
    >
      {/* Banner de retroalimentación de la jugada previa */}
      {lastTurn && (
        <div
          role="status"
          aria-label="Resultado del último turno"
          className={`mb-3 inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs sm:text-sm font-medium shadow-md transition-all ${
            lastTurn.isCorrect
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
          }`}
        >
          {lastTurn.isCorrect ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>
                ¡Acierto! <strong>{lastTurn.card.title}</strong> se estrenó en{' '}
                <strong>{lastTurn.card.year}</strong>
              </span>
            </>
          ) : (
            <>
              <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
              <span>
                Fallo: <strong>{lastTurn.card.title}</strong> es de{' '}
                <strong>{lastTurn.card.year}</strong> (reubicada en su lugar)
              </span>
            </>
          )}
        </div>
      )}

      <div className="relative flex flex-col items-center">
        <div
          ref={setNodeRef}
          style={dragStyle}
          {...listeners}
          {...attributes}
          className={`group relative w-36 sm:w-44 aspect-[2/3] rounded-2xl border-2 border-indigo-400/60 bg-slate-900 shadow-2xl shadow-indigo-950/60 overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing transition-opacity ${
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

          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent px-2.5 py-2 flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-200">
              <GripVertical className="h-3.5 w-3.5 text-indigo-400" />
              ¿De qué año es?
            </span>
          </div>
        </div>

        {/* Botón independiente de zoom para inspección en móvil/escritorio */}
        <button
          type="button"
          onClick={onOpenZoom}
          aria-label="Ampliar póster"
          className="absolute -top-2 -right-3 z-10 inline-flex items-center justify-center rounded-full border border-slate-700 bg-slate-900/95 hover:bg-indigo-600 p-2 text-slate-200 hover:text-white shadow-lg transition-colors cursor-pointer"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-2.5 text-xs text-slate-400 text-center">
        Arrastra el póster o pulsa un espacio{' '}
        <span className="text-indigo-300 font-semibold">+ Aquí</span> en la
        línea de tiempo
      </p>
    </section>
  );
}
