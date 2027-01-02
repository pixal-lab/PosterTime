import {
  Bug,
  CalendarDays,
  Check,
  ExternalLink,
  Film,
  Flame,
  Heart,
  Info,
  Layers,
  Play,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Trophy,
  Tv,
  Users,
} from 'lucide-react';
import {
  countCustomSettings,
  formatFilterSummary,
  type MatchSettings,
} from '@/engine/filters';
import { formatDurationLabel } from '@/engine/gameSession';
import { buildBugReportUrl } from '@/services/bugReport';
import { TIMED_DURATIONS, type TimedDurationSeconds } from '@/types/game';
import type { CatalogManifest, Difficulty, GameMode } from '@/types/media';

export type DailyChallengeStatus = 'new' | 'in-progress' | 'done';

export interface DailyChallengeSummary {
  number: number;
  status: DailyChallengeStatus;
  streak: number;
}

export interface StartScreenProps {
  manifest: CatalogManifest;
  mode: GameMode;
  difficulty: Difficulty;
  isLoading: boolean;
  errorMessage: string | null;
  daily: DailyChallengeSummary;
  settings: MatchSettings;
  filteredPoolCount: number | null;
  onModeChange: (mode: GameMode) => void;
  onDifficultyChange: (difficulty: Difficulty) => void;
  onOpenConfig: () => void;
  onStart: () => void;
  onStartDaily: () => void;
  onStartTimed: (durationSeconds: TimedDurationSeconds) => void;
  onOpenMultiplayer?: () => void;
  onOpenAbout: () => void;
}

const SHOWCASE_POSTERS: Record<
  GameMode,
  Array<{ year?: number; posterUrl: string }>
> = {
  movies: [
    {
      year: 2010,
      posterUrl:
        'https://image.tmdb.org/t/p/w500/ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg',
    },
    {
      posterUrl:
        'https://image.tmdb.org/t/p/w500/RYMX2wcKCBAr24UyPD7xwmjaTn.jpg',
    },
    {
      year: 2014,
      posterUrl:
        'https://image.tmdb.org/t/p/w500/yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg',
    },
  ],
  anime: [
    {
      year: 2006,
      posterUrl:
        'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx1535-kUgkcrfOrkUM.jpg',
    },
    {
      posterUrl:
        'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx21459-nYh85uj2Fuwr.jpg',
    },
    {
      year: 2019,
      posterUrl:
        'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx101922-WBsBl0ClmgYL.jpg',
    },
  ],
};

export function StartScreen({
  manifest,
  mode,
  difficulty,
  isLoading,
  errorMessage,
  daily,
  settings,
  filteredPoolCount,
  onModeChange,
  onDifficultyChange,
  onOpenConfig,
  onStart,
  onStartDaily,
  onStartTimed,
  onOpenMultiplayer,
  onOpenAbout,
}: StartScreenProps) {
  const moviesTotalCount =
    manifest.counts.movies.popular + manifest.counts.movies.extended;
  const animeTotalCount =
    manifest.counts.anime.popular + manifest.counts.anime.extended;

  const activePoolCount =
    mode === 'movies'
      ? difficulty === 'popular'
        ? manifest.counts.movies.popular
        : moviesTotalCount
      : difficulty === 'popular'
        ? manifest.counts.anime.popular
        : animeTotalCount;

  const effectivePoolCount = filteredPoolCount ?? activePoolCount;
  const customCount = countCustomSettings(mode, settings);
  const filterSummary = formatFilterSummary(mode, settings.filters);
  const minForFree = settings.targetScore + 1;
  const hasTooFewForFree = effectivePoolCount < minForFree;

  const showcase = SHOWCASE_POSTERS[mode];

  return (
    <div className="relative h-full w-full overflow-hidden flex flex-col justify-between gap-1.5 sm:gap-3 bg-slate-950 px-3 sm:px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      {/* Iluminación ambiental de fondo */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 transition-opacity duration-500 ${
          mode === 'movies'
            ? 'bg-[radial-gradient(circle_at_50%_18%,_rgba(99,102,241,0.28),_rgba(15,23,42,0)_62%)]'
            : 'bg-[radial-gradient(circle_at_50%_18%,_rgba(192,132,252,0.28),_rgba(15,23,42,0)_62%)]'
        }`}
      />

      <div className="relative z-10 flex-1 flex flex-col items-center justify-center max-w-md w-full mx-auto py-1">
        {/* Vitrina visual en abanico de 3 pósteres */}
        <div
          aria-hidden="true"
          className="relative flex items-center justify-center mb-1.5 sm:mb-4 h-20 sm:h-32 select-none"
        >
          {/* Carta izquierda con año */}
          <div className="w-16 sm:w-20 aspect-[2/3] rounded-xl border border-slate-700/80 bg-slate-900 shadow-xl overflow-hidden -rotate-12 -mr-4 opacity-85 transition-transform duration-300">
            <img
              src={showcase[0].posterUrl}
              alt=""
              className="h-full w-full object-cover"
            />
            <span className="absolute top-1.5 left-1.5 rounded-md bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-extrabold text-indigo-300">
              {showcase[0].year}
            </span>
          </div>

          {/* Carta central destacada (misteriosa) */}
          <div className="relative z-10 w-20 sm:w-24 aspect-[2/3] rounded-2xl border-2 border-indigo-400 bg-slate-900 shadow-2xl shadow-indigo-500/30 overflow-hidden scale-105 transition-transform duration-300">
            <img
              src={showcase[1].posterUrl}
              alt=""
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-indigo-950/75 via-transparent to-transparent flex items-end justify-center pb-2">
              <span className="inline-flex items-center justify-center rounded-full bg-indigo-500 p-1.5 text-white shadow-lg">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>

          {/* Carta derecha con año */}
          <div className="w-16 sm:w-20 aspect-[2/3] rounded-xl border border-slate-700/80 bg-slate-900 shadow-xl overflow-hidden rotate-12 -ml-4 opacity-85 transition-transform duration-300">
            <img
              src={showcase[2].posterUrl}
              alt=""
              className="h-full w-full object-cover"
            />
            <span className="absolute top-1.5 right-1.5 rounded-md bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-extrabold text-indigo-300">
              {showcase[2].year}
            </span>
          </div>
        </div>

        {/* Marca y propuesta de valor directa */}
        <div className="text-center mb-2 sm:mb-4">
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            Poster
            <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-amber-300 bg-clip-text text-transparent">
              Time
            </span>
          </h1>
          <p className="mt-1 text-sm font-medium text-slate-300">
            Ordena cada estreno en la historia
          </p>

          {/* Reglas visuales instantáneas con iconos */}
          <button
            type="button"
            onClick={onOpenConfig}
            aria-label="Configurar partida"
            className="mt-2 inline-flex items-center gap-2.5 rounded-full border border-slate-800/90 hover:border-indigo-400/60 bg-slate-900/75 hover:bg-slate-800/80 px-3.5 py-1 text-xs font-semibold text-slate-200 backdrop-blur-sm transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              <span>{settings.targetScore}</span>
            </span>
            <span className="h-3.5 w-px bg-slate-700" />
            <span className="inline-flex items-center gap-1">
              <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
              <span>{settings.initialLives}</span>
            </span>
            <span className="h-3.5 w-px bg-slate-700" />
            <span className="inline-flex items-center gap-1 text-indigo-300">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Configurar</span>
              {customCount > 0 && (
                <span className="ml-0.5 rounded-full bg-indigo-500 px-1.5 py-0.2 text-[10px] font-bold text-white">
                  {customCount}
                </span>
              )}
            </span>
          </button>

          {filterSummary && (
            <p className="mt-1.5 text-[11px] font-medium text-cyan-300/90 line-clamp-1 max-w-sm mx-auto">
              {filterSummary}
            </p>
          )}
        </div>

        {/* Panel comercial de selección y CTA */}
        <div className="w-full rounded-3xl border border-slate-800/90 bg-slate-900/75 p-3 sm:p-4 shadow-2xl backdrop-blur-md space-y-2 sm:space-y-3">
          {/* Tarjetas de modo */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              aria-pressed={mode === 'movies'}
              onClick={() => onModeChange('movies')}
              className={`group relative flex items-center gap-2.5 rounded-2xl border p-2.5 sm:p-3 text-left transition-all cursor-pointer ${
                mode === 'movies'
                  ? 'border-indigo-400 bg-gradient-to-br from-indigo-500/25 to-slate-900 text-white shadow-lg shadow-indigo-500/15'
                  : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <div
                className={`rounded-xl p-2.5 transition-colors ${
                  mode === 'movies'
                    ? 'bg-indigo-500 text-white'
                    : 'bg-slate-900 text-slate-400 group-hover:text-slate-200'
                }`}
              >
                <Film className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="font-bold text-sm sm:text-base leading-tight">
                  Películas
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {moviesTotalCount}
                </p>
              </div>
            </button>

            <button
              type="button"
              aria-pressed={mode === 'anime'}
              onClick={() => onModeChange('anime')}
              className={`group relative flex items-center gap-2.5 rounded-2xl border p-2.5 sm:p-3 text-left transition-all cursor-pointer ${
                mode === 'anime'
                  ? 'border-violet-400 bg-gradient-to-br from-violet-500/25 to-slate-900 text-white shadow-lg shadow-violet-500/15'
                  : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <div
                className={`rounded-xl p-2.5 transition-colors ${
                  mode === 'anime'
                    ? 'bg-violet-500 text-white'
                    : 'bg-slate-900 text-slate-400 group-hover:text-slate-200'
                }`}
              >
                <Tv className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="font-bold text-sm sm:text-base leading-tight">
                  Anime
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {animeTotalCount}
                </p>
              </div>
            </button>
          </div>

          {/* Selector segmentado de dificultad */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-800 bg-slate-950/80 p-1">
            <button
              type="button"
              aria-pressed={difficulty === 'popular'}
              onClick={() => onDifficultyChange('popular')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 px-3 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                difficulty === 'popular'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Flame
                className={`h-3.5 w-3.5 ${
                  difficulty === 'popular'
                    ? 'text-amber-400'
                    : 'text-slate-500'
                }`}
              />
              <span>Populares</span>
            </button>

            <button
              type="button"
              aria-pressed={difficulty === 'all'}
              onClick={() => onDifficultyChange('all')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 px-3 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                difficulty === 'all'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers
                className={`h-3.5 w-3.5 ${
                  difficulty === 'all' ? 'text-indigo-400' : 'text-slate-500'
                }`}
              />
              <span>Todo</span>
            </button>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200 text-center"
            >
              {errorMessage}
            </div>
          )}

          {/* CTA Principal */}
          <button
            type="button"
            disabled={isLoading || hasTooFewForFree}
            onClick={onStart}
            aria-label={`Jugar ${effectivePoolCount}`}
            className="w-full flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-600 hover:from-indigo-500 hover:via-violet-500 hover:to-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed px-6 py-3 text-base font-extrabold text-white shadow-xl shadow-indigo-600/30 hover:scale-[1.01] active:scale-[0.99] transition-all cursor-pointer"
          >
            <Play className="h-5 w-5 fill-current" />
            <span>{isLoading ? 'Cargando' : 'Jugar'}</span>
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs font-bold text-indigo-100">
              {effectivePoolCount}
            </span>
          </button>

          {/* Reto diario: misma secuencia para todos hoy (siempre catálogo Populares) */}
          <button
            type="button"
            disabled={isLoading}
            onClick={onStartDaily}
            aria-label={`Reto diario #${daily.number}`}
            data-daily-status={daily.status}
            className={`w-full flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              daily.status === 'done'
                ? 'border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/15'
                : 'border-amber-400/40 bg-amber-400/10 hover:bg-amber-400/15'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <CalendarDays
                className={`h-5 w-5 shrink-0 ${
                  daily.status === 'done' ? 'text-emerald-400' : 'text-amber-300'
                }`}
              />
              <span className="min-w-0">
                <span className="block text-sm font-extrabold text-white leading-tight">
                  Diario #{daily.number}
                </span>
                <span className="block text-[11px] font-medium text-slate-400">
                  {daily.status === 'done'
                    ? 'Ver resultado'
                    : daily.status === 'in-progress'
                      ? 'Continuar'
                      : 'Mismo reto para todos hoy'}
                </span>
              </span>
            </span>

            <span className="inline-flex items-center gap-2 shrink-0">
              {daily.streak > 0 && (
                <span
                  title="Racha de días"
                  className="inline-flex items-center gap-1 rounded-full bg-slate-950/70 px-2 py-0.5 text-xs font-bold text-orange-300"
                >
                  <Flame className="h-3.5 w-3.5" />
                  {daily.streak}
                </span>
              )}
              {daily.status === 'done' && (
                <Check className="h-4 w-4 text-emerald-400" />
              )}
            </span>
          </button>

          {/* Modo Contrarreloj: vidas infinitas y aciertos antes de que se acabe el tiempo */}
          <div
            aria-label="Modo contrarreloj"
            className="flex items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-950/70 px-3 py-2"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 shrink-0">
              <Timer className="h-4 w-4 text-cyan-400" />
              <span>Contrarreloj</span>
            </span>

            <div className="flex items-center gap-1.5">
              {TIMED_DURATIONS.map((duration) => (
                <button
                  key={duration}
                  type="button"
                  disabled={isLoading || effectivePoolCount < 2}
                  onClick={() => onStartTimed(duration)}
                  aria-label={`Jugar contrarreloj ${formatDurationLabel(duration)}`}
                  className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 hover:bg-cyan-500/20 hover:border-cyan-400 disabled:opacity-50 disabled:cursor-not-allowed px-2.5 py-1 text-xs font-bold text-cyan-200 transition-colors cursor-pointer"
                >
                  {formatDurationLabel(duration)}
                </button>
              ))}
            </div>
          </div>

          {/* Modo Multijugador Party */}
          {onOpenMultiplayer && (
            <button
              type="button"
              disabled={isLoading}
              onClick={onOpenMultiplayer}
              className="w-full flex items-center justify-between gap-3 rounded-2xl border border-fuchsia-500/40 bg-fuchsia-500/10 hover:bg-fuchsia-500/15 hover:border-fuchsia-400/70 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2.5 text-left transition-all cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Users className="h-5 w-5 text-fuchsia-300 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-extrabold text-white leading-tight">
                    Multijugador
                  </span>
                  <span className="block text-[11px] font-medium text-slate-400">
                    Salas con amigos · turnos y robos
                  </span>
                </span>
              </span>
              <span className="rounded-full bg-fuchsia-500/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-fuchsia-200">
                Party
              </span>
            </button>
          )}
        </div>
      </div>

      <footer className="relative z-10 shrink-0 pb-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <button
          type="button"
          onClick={onOpenAbout}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-800/80 bg-slate-900/60 hover:bg-slate-800/80 px-3 py-1 text-[11px] font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
        >
          <Info className="h-3 w-3 text-indigo-400" />
          <span>Acerca de</span>
        </button>
        <a
          href={buildBugReportUrl()}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-rose-300 transition-colors"
        >
          <Bug className="h-3 w-3" />
          <span>Reportar bug</span>
        </a>
        <a
          href="https://pahumada.cl"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-amber-300 transition-colors"
        >
          <span>por pahumada.cl</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </footer>
    </div>
  );
}
