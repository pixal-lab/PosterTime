import { useEffect } from 'react';
import { X } from 'lucide-react';

export interface PosterZoomTarget {
  posterUrl: string;
  title?: string;
  year?: number;
}

export interface PosterZoomModalProps extends PosterZoomTarget {
  onClose: () => void;
}

export function PosterZoomModal({
  posterUrl,
  title,
  year,
  onClose,
}: PosterZoomModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Vista ampliada del póster"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[92dvh] max-w-md w-full flex flex-col items-center"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar vista ampliada"
          className="absolute -top-3 -right-3 z-10 rounded-full border border-slate-700 bg-slate-900 p-2 text-slate-200 hover:bg-slate-800 shadow-xl cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <img
          src={posterUrl}
          alt={title ? `Póster de ${title}` : 'Póster ampliado'}
          className="max-h-[80dvh] w-auto rounded-2xl border border-slate-700/90 shadow-2xl object-contain"
        />

        {(title || year !== undefined) && (
          <div className="mt-3 inline-flex items-center gap-2.5 rounded-full border border-slate-800 bg-slate-900/95 px-4 py-1.5 shadow-lg max-w-full">
            {year !== undefined && (
              <span className="shrink-0 rounded-md bg-indigo-500 px-2 py-0.5 text-xs font-extrabold text-white">
                {year}
              </span>
            )}
            {title && (
              <span className="text-xs sm:text-sm font-semibold text-slate-100 truncate">
                {title}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
