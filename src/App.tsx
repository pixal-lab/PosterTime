import { useCallback, useEffect, useMemo, useState } from 'react';
import manifestData from '@data/manifest.json';
import { AboutScreen } from '@/components/AboutScreen';
import { GameBoard } from '@/components/GameBoard';
import { GameOverModal } from '@/components/GameOverModal';
import {
  StartScreen,
  type DailyChallengeSummary,
} from '@/components/StartScreen';
import { getDailyNumber, toLocalDateIso } from '@/engine/daily';
import {
  createDailySession,
  createGameSession,
  createTimedSession,
  discardBrokenCurrentCard,
  placeCurrentCard,
  tickTimedSession,
} from '@/engine/gameSession';
import {
  loadCatalog,
  preloadUpcomingPosters,
} from '@/services/catalogLoader';
import {
  getDefaultStorage,
  loadDailySession,
  loadDailyStats,
  recordDailyResult,
  saveDailySession,
  type StorageLike,
} from '@/services/dailyStorage';
import type { GameSessionState, TimedDurationSeconds } from '@/types/game';
import type {
  CatalogManifest,
  Difficulty,
  GameMode,
  MediaCard,
} from '@/types/media';

const defaultManifest: CatalogManifest = manifestData;
const defaultNow = () => new Date();

export interface AppProps {
  manifest?: CatalogManifest;
  catalogProvider?: (
    mode: GameMode,
    difficulty: Difficulty,
  ) => Promise<MediaCard[]>;
  enablePreload?: boolean;
  initialLives?: number;
  targetScore?: number;
  seed?: string | number;
  /** Reloj inyectable (tests) para resolver la fecha del reto diario. */
  now?: () => Date;
  /** Almacenamiento inyectable (tests). Por defecto `localStorage`. */
  storage?: StorageLike | null;
}

export default function App({
  manifest = defaultManifest,
  catalogProvider = loadCatalog,
  enablePreload = true,
  initialLives,
  targetScore,
  seed,
  now = defaultNow,
  storage = getDefaultStorage(),
}: AppProps = {}) {
  const [mode, setMode] = useState<GameMode>('movies');
  const [difficulty, setDifficulty] = useState<Difficulty>('popular');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [session, setSession] = useState<GameSessionState | null>(null);
  const [showAbout, setShowAbout] = useState(false);
  // Se incrementa al persistir el reto diario para refrescar resúmenes derivados
  const [dailyVersion, setDailyVersion] = useState(0);

  const todayIso = toLocalDateIso(now());

  const startNewGame = useCallback(
    async (selectedMode: GameMode, selectedDifficulty: Difficulty) => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const cards = await catalogProvider(selectedMode, selectedDifficulty);
        const newSession = createGameSession(cards, {
          mode: selectedMode,
          difficulty: selectedDifficulty,
          initialLives,
          targetScore,
          seed,
        });
        setSession(newSession);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'No se pudo cargar el catálogo estático.',
        );
      } finally {
        setIsLoading(false);
      }
    },
    [catalogProvider, initialLives, seed, targetScore],
  );

  const startDailyGame = useCallback(
    async (selectedMode: GameMode) => {
      const dateIso = toLocalDateIso(now());

      // Retomar el reto en curso o mostrar el resultado si ya se jugó hoy
      const saved = loadDailySession(selectedMode, dateIso, storage);
      if (saved) {
        setErrorMessage(null);
        setSession(saved);
        return;
      }

      setIsLoading(true);
      setErrorMessage(null);
      try {
        const cards = await catalogProvider(selectedMode, 'popular');
        setSession(
          createDailySession(cards, selectedMode, dateIso, {
            initialLives,
            targetScore,
          }),
        );
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'No se pudo cargar el reto diario.',
        );
      } finally {
        setIsLoading(false);
      }
    },
    [catalogProvider, initialLives, now, storage, targetScore],
  );

  const startTimedGame = useCallback(
    async (
      selectedMode: GameMode,
      selectedDifficulty: Difficulty,
      durationSeconds: TimedDurationSeconds,
    ) => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const cards = await catalogProvider(selectedMode, selectedDifficulty);
        setSession(
          createTimedSession(
            cards,
            selectedMode,
            selectedDifficulty,
            durationSeconds,
            { seed },
          ),
        );
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'No se pudo iniciar el modo contrarreloj.',
        );
      } finally {
        setIsLoading(false);
      }
    },
    [catalogProvider, seed],
  );

  // Reloj del modo contrarreloj
  const isTimedPlaying =
    session?.variant === 'timed' && session.status === 'playing';
  useEffect(() => {
    if (!isTimedPlaying) return;
    const timerId = window.setInterval(() => {
      setSession((prev) => (prev ? tickTimedSession(prev, 1) : prev));
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [isTimedPlaying]);

  // Persistir el reto diario en cada jugada y registrar estadísticas al terminar
  useEffect(() => {
    if (!session || session.variant !== 'daily') return;
    saveDailySession(session, storage);
    if (session.status !== 'playing') {
      recordDailyResult(session, storage);
    }
    setDailyVersion((v) => v + 1);
  }, [session, storage]);

  // Precargar silenciosamente las próximas 2 cartas mientras el jugador piensa su turno
  useEffect(() => {
    if (!enablePreload || !session || session.status !== 'playing') return;
    if (session.upcomingDeck.length > 0) {
      void preloadUpcomingPosters(session.upcomingDeck, 2);
    }
  }, [enablePreload, session]);

  const dailySummary = useMemo<DailyChallengeSummary>(() => {
    void dailyVersion;
    const saved = loadDailySession(mode, todayIso, storage);
    const stats = loadDailyStats(mode, todayIso, storage);
    return {
      number: getDailyNumber(todayIso),
      status: !saved
        ? 'new'
        : saved.status === 'playing'
          ? 'in-progress'
          : 'done',
      streak: stats.currentStreak,
    };
  }, [dailyVersion, mode, storage, todayIso]);

  const handlePlaceCard = useCallback((insertIndex: number) => {
    setSession((prev) => (prev ? placeCurrentCard(prev, insertIndex) : prev));
  }, []);

  const handleBrokenPoster = useCallback(() => {
    setSession((prev) => (prev ? discardBrokenCurrentCard(prev) : prev));
  }, []);

  if (!session) {
    if (showAbout) {
      return (
        <AboutScreen manifest={manifest} onBack={() => setShowAbout(false)} />
      );
    }

    return (
      <StartScreen
        manifest={manifest}
        mode={mode}
        difficulty={difficulty}
        isLoading={isLoading}
        errorMessage={errorMessage}
        daily={dailySummary}
        onModeChange={setMode}
        onDifficultyChange={setDifficulty}
        onStart={() => void startNewGame(mode, difficulty)}
        onStartDaily={() => void startDailyGame(mode)}
        onStartTimed={(duration) =>
          void startTimedGame(mode, difficulty, duration)
        }
        onOpenAbout={() => setShowAbout(true)}
      />
    );
  }

  if (
    session.status === 'won' ||
    session.status === 'lost' ||
    session.status === 'finished'
  ) {
    const isDaily = session.variant === 'daily';
    const isTimed = session.variant === 'timed';
    return (
      <GameOverModal
        session={session}
        dailyStats={
          isDaily ? loadDailyStats(session.mode, todayIso, storage) : null
        }
        now={now}
        onPlayAgain={() => {
          if (isTimed && session.timeLimitSeconds !== null) {
            void startTimedGame(
              session.mode,
              session.difficulty,
              session.timeLimitSeconds as TimedDurationSeconds,
            );
            return;
          }
          void startNewGame(
            session.mode,
            isDaily ? 'popular' : session.difficulty,
          );
        }}
        onChangeMode={() => setSession(null)}
      />
    );
  }

  return (
    <GameBoard
      session={session}
      onPlaceCard={handlePlaceCard}
      onBrokenPoster={handleBrokenPoster}
      onRestart={() => {
        if (session.variant === 'timed' && session.timeLimitSeconds !== null) {
          void startTimedGame(
            session.mode,
            session.difficulty,
            session.timeLimitSeconds as TimedDurationSeconds,
          );
          return;
        }
        void startNewGame(session.mode, session.difficulty);
      }}
      onExitToMenu={() => setSession(null)}
    />
  );
}
