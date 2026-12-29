import { useEffect } from 'react';
import { X } from 'lucide-react';

export interface PosterZoomModalProps {
  posterUrl: string;
  onClose: () => void;
}

export function PosterZoomModal({ posterUrl, onClose }: PosterZoomModalProps) {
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
        className="relative max-h-[90vh] max-w-md w-full flex flex-col items-center"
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
          alt="Póster misterioso ampliado"
          className="max-h-[84vh] w-auto rounded-2xl border border-slate-700 shadow-2xl object-contain"
        />
      </div>
    </div>
  );
}
