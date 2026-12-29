import { useEffect } from 'react';
import {
  Check,
  Heart,
  RotateCcw,
  SlidersHorizontal,
  Trophy,
  X,
} from 'lucide-react';
import {
  DECADE_OPTIONS,
  DEFAULT_MATCH_SETTINGS,
  DEMOGRAPHIC_OPTIONS,
  filterCatalog,
  GENRE_OPTIONS,
  LIVES_OPTIONS,
  TARGET_SCORE_OPTIONS,
  type DecadeKey,
  type MatchSettings,
} from '@/engine/filters';
import type { Difficulty, GameMode, MediaCard } from '@/types/media';

export interface GameConfigModalProps {
  mode: GameMode;
  difficulty: Difficulty;
  settings: MatchSettings;
  catalog: readonly MediaCard[] | null;
  isLoadingCatalog: boolean;
  onChange: (next: MatchSettings) => void;
  onClose: () => void;
}

function toggleItem<T>(list: readonly T[], value: T): T[] {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];
}

export function GameConfigModal({
  mode,
  difficulty,
  settings,
  catalog,
  isLoadingCatalog,
  onChange,
  onClose,
}: GameConfigModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const matchingCount = catalog
    ? filterCatalog(catalog, mode, settings.filters).length
    : null;
  const minRequired = settings.targetScore + 1;
  const hasTooFewForFree =
    matchingCount !== null && matchingCount < minRequired;

  const updateFilters = (patch: Partial<MatchSettings['filters']>) => {
    onChange({
      ...settings,
      filters: { ...settings.filters, ...patch },
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configurar partida"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-3xl border border-slate-700/90 bg-slate-900 shadow-2xl overflow-hidden"
      >
        {/* Cabecera */}
        <header className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center rounded-xl bg-indigo-500/15 border border-indigo-500/30 p-2 text-indigo-400">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white leading-tight">
                Configurar partida
              </h2>
              <p className="text-[11px] text-slate-400">
                {mode === 'movies' ? 'Películas' : 'Anime'} ·{' '}
                {difficulty === 'popular' ? 'Populares' : 'Todo'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar configuración"
            className="rounded-xl border border-slate-800 bg-slate-950/70 hover:bg-slate-800 p-2 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Cuerpo desplazable */}
        <div className="no-scrollbar flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
          {/* Reglas de partida libre */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Reglas (modo Libre)
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Trophy className="h-3.5 w-3.5 text-amber-400" />
                  <span>Meta de cartas</span>
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {TARGET_SCORE_OPTIONS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={settings.targetScore === value}
                      aria-label={`Meta ${value} cartas`}
                      onClick={() =>
                        onChange({ ...settings, targetScore: value })
                      }
                      className={`rounded-xl border py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                        settings.targetScore === value
                          ? 'border-indigo-400 bg-indigo-500/25 text-white'
                          : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
                  <span>Vidas</span>
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {LIVES_OPTIONS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={settings.initialLives === value}
                      aria-label={`${value} ${value === 1 ? 'vida' : 'vidas'}`}
                      onClick={() =>
                        onChange({ ...settings, initialLives: value })
                      }
                      className={`rounded-xl border py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                        settings.initialLives === value
                          ? 'border-rose-400 bg-rose-500/20 text-white'
                          : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Décadas */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Época
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {DECADE_OPTIONS[mode].map((decade) => {
                const active = settings.filters.decades.includes(decade.key);
                return (
                  <button
                    key={decade.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateFilters({
                        decades: toggleItem<DecadeKey>(
                          settings.filters.decades,
                          decade.key,
                        ),
                      })
                    }
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-amber-400/20 text-amber-100'
                        : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {decade.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Demografía (solo Anime) */}
          {mode === 'anime' && (
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Demografía
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {DEMOGRAPHIC_OPTIONS.map((demo) => {
                  const active = settings.filters.demographics.includes(demo);
                  return (
                    <button
                      key={demo}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        updateFilters({
                          demographics: toggleItem(
                            settings.filters.demographics,
                            demo,
                          ),
                        })
                      }
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'border-violet-400 bg-violet-500/25 text-violet-100'
                          : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      {demo}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Géneros */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Géneros
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {GENRE_OPTIONS[mode].map((genre) => {
                const active = settings.filters.genres.includes(genre);
                return (
                  <button
                    key={genre}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateFilters({
                        genres: toggleItem(settings.filters.genres, genre),
                      })
                    }
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {genre}
                  </button>
                );
              })}
            </div>
          </section>

          {hasTooFewForFree && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
            >
              Con esta combinación solo hay{' '}
              <strong>{matchingCount}</strong> cartas (se necesitan al menos{' '}
              <strong>{minRequired}</strong> para una meta de{' '}
              {settings.targetScore}).
            </div>
          )}

          <p className="text-[11px] text-slate-500">
            El Modo Diario no usa filtros ni reglas personalizadas.
          </p>
        </div>

        {/* Pie fijo con contador en vivo */}
        <footer className="shrink-0 flex items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-800 bg-slate-950/60">
          <div className="text-xs text-slate-300">
            {isLoadingCatalog ? (
              <span>Calculando...</span>
            ) : matchingCount !== null ? (
              <span>
                <strong
                  data-testid="filtered-pool-count"
                  className={
                    hasTooFewForFree ? 'text-rose-300' : 'text-emerald-300'
                  }
                >
                  {matchingCount}
                </strong>{' '}
                cartas coinciden
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChange(DEFAULT_MATCH_SETTINGS)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Limpiar</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Listo</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
