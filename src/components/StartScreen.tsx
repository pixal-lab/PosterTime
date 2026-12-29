import {
  Award,
  Film,
  Flame,
  Layers,
  Play,
  Sparkles,
  Tv,
} from 'lucide-react';
import type { CatalogManifest, Difficulty, GameMode } from '@/types/media';

export interface StartScreenProps {
  manifest: CatalogManifest;
  mode: GameMode;
  difficulty: Difficulty;
  isLoading: boolean;
  errorMessage: string | null;
  onModeChange: (mode: GameMode) => void;
  onDifficultyChange: (difficulty: Difficulty) => void;
  onStart: () => void;
}

export function StartScreen({
  manifest,
  mode,
  difficulty,
  isLoading,
  errorMessage,
  onModeChange,
  onDifficultyChange,
  onStart,
}: StartScreenProps) {
  const moviesPopularCount = manifest.counts.movies.popular;
  const moviesTotalCount =
    manifest.counts.movies.popular + manifest.counts.movies.extended;
  const animePopularCount = manifest.counts.anime.popular;
  const animeTotalCount =
    manifest.counts.anime.popular + manifest.counts.anime.extended;

  const activePoolCount =
    mode === 'movies'
      ? difficulty === 'popular'
        ? moviesPopularCount
        : moviesTotalCount
      : difficulty === 'popular'
        ? animePopularCount
        : animeTotalCount;

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col justify-between bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-950/50 via-slate-950 to-slate-950 px-4 py-4 sm:py-6">
      <div className="flex-1 min-h-0 flex items-center justify-center">
        <div className="w-full max-w-lg rounded-3xl border border-slate-800/90 bg-slate-900/80 p-5 sm:p-7 shadow-2xl backdrop-blur-md">
          <div className="text-center mb-5 sm:mb-6">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300 mb-2.5">
              <Sparkles className="h-3.5 w-3.5" />
              Desafío Cronológico Visual
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white mb-2">
              Poster<span className="text-indigo-400">Time</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
              Ubica cada póster en su año correcto dentro de la línea de tiempo.
              Consigue <strong className="text-white">10 aciertos</strong> antes
              de agotar tus <strong className="text-rose-400">3 vidas</strong>.
            </p>
          </div>

          <div className="space-y-4 sm:space-y-5">
            {/* Selector de categoría */}
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                <Layers className="h-3.5 w-3.5 text-indigo-400" />
                Elige categoría
              </span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  aria-pressed={mode === 'movies'}
                  onClick={() => onModeChange('movies')}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 sm:p-4 text-center transition-all cursor-pointer ${
                    mode === 'movies'
                      ? 'border-indigo-500 bg-indigo-500/15 text-white shadow-lg shadow-indigo-500/10'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <Film
                    className={`h-6 w-6 sm:h-7 sm:w-7 ${mode === 'movies' ? 'text-indigo-400' : 'text-slate-500'}`}
                  />
                  <div>
                    <p className="font-semibold text-sm sm:text-base">
                      Películas
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {moviesTotalCount} títulos
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  aria-pressed={mode === 'anime'}
                  onClick={() => onModeChange('anime')}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 sm:p-4 text-center transition-all cursor-pointer ${
                    mode === 'anime'
                      ? 'border-indigo-500 bg-indigo-500/15 text-white shadow-lg shadow-indigo-500/10'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <Tv
                    className={`h-6 w-6 sm:h-7 sm:w-7 ${mode === 'anime' ? 'text-indigo-400' : 'text-slate-500'}`}
                  />
                  <div>
                    <p className="font-semibold text-sm sm:text-base">
                      Series de Anime
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {animeTotalCount} series TV
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Selector de dificultad */}
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                <Award className="h-3.5 w-3.5 text-indigo-400" />
                Dificultad del mazo
              </span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  aria-pressed={difficulty === 'popular'}
                  onClick={() => onDifficultyChange('popular')}
                  className={`rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                    difficulty === 'popular'
                      ? 'border-emerald-500/80 bg-emerald-500/10 text-white'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <p className="inline-flex items-center gap-1.5 font-semibold text-sm">
                    <Flame className="h-4 w-4 text-emerald-400 shrink-0" />
                    Populares
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Clásicos y éxitos reconocidos
                  </p>
                </button>

                <button
                  type="button"
                  aria-pressed={difficulty === 'all'}
                  onClick={() => onDifficultyChange('all')}
                  className={`rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                    difficulty === 'all'
                      ? 'border-amber-500/80 bg-amber-500/10 text-white'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <p className="inline-flex items-center gap-1.5 font-semibold text-sm">
                    <Layers className="h-4 w-4 text-amber-400 shrink-0" />
                    Todo
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Catálogo completo curado
                  </p>
                </button>
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200"
              >
                {errorMessage}
              </div>
            )}

            <button
              type="button"
              disabled={isLoading || activePoolCount < 2}
              onClick={onStart}
              className="w-full flex items-center justify-center gap-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed px-6 py-3.5 text-sm sm:text-base font-bold text-white shadow-lg shadow-indigo-600/25 transition-all cursor-pointer"
            >
              <Play className="h-5 w-5 fill-current" />
              {isLoading
                ? 'Preparando mazo'
                : `Jugar con ${activePoolCount} obras disponibles`}
            </button>
          </div>
        </div>
      </div>

      <footer className="shrink-0 pt-2 text-center text-[11px] text-slate-500 max-w-md mx-auto leading-snug">
        PosterTime utiliza metadatos estáticos recopilados previamente de TMDB y
        AniList. Este producto utiliza datos de TMDB pero no está avalado ni
        certificado por TMDB.
      </footer>
    </div>
  );
}
