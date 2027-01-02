import { useCallback, useEffect, useMemo, useState } from 'react';
import manifestData from '@data/manifest.json';
import { AboutScreen } from '@/components/AboutScreen';
import { GameBoard } from '@/components/GameBoard';
import { GameConfigModal } from '@/components/GameConfigModal';
import { GameOverModal } from '@/components/GameOverModal';
import {
  StartScreen,
  type DailyChallengeSummary,
} from '@/components/StartScreen';
import {
  readRoomCodeFromUrl,
  useMultiplayerRoom,
} from '@/multiplayer/client';
import {
  MultiplayerModal,
  PartyBoard,
  PartyGameOverModal,
  RoomLobby,
} from '@/multiplayer/components';
import { getDailyNumber, toLocalDateIso } from '@/engine/daily';
import {
  DEFAULT_MATCH_SETTINGS,
  filterCatalog,
  hasActiveFilters,
  sanitizeFiltersForMode,
  type MatchSettings,
} from '@/engine/filters';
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
  const [showConfig, setShowConfig] = useState(false);
  const [showMultiplayerModal, setShowMultiplayerModal] = useState(
    () => readRoomCodeFromUrl() !== null,
  );
  const mp = useMultiplayerRoom();
  const [settings, setSettings] = useState<MatchSettings>(() => ({
    ...DEFAULT_MATCH_SETTINGS,
    targetScore: targetScore ?? DEFAULT_MATCH_SETTINGS.targetScore,
    initialLives: initialLives ?? DEFAULT_MATCH_SETTINGS.initialLives,
  }));
  const [previewCatalog, setPreviewCatalog] = useState<MediaCard[] | null>(
    null,
  );
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  // Se incrementa al persistir el reto diario para refrescar resúmenes derivados
  const [dailyVersion, setDailyVersion] = useState(0);

  const todayIso = toLocalDateIso(now());
  const filtersActive = hasActiveFilters(settings.filters);

  // Al cambiar de modo, descartar filtros que no aplican (ej. demografías en Películas)
  const handleModeChange = useCallback((nextMode: GameMode) => {
    setMode(nextMode);
    setSettings((prev) => ({
      ...prev,
      filters: sanitizeFiltersForMode(nextMode, prev.filters),
    }));
  }, []);

  // Cargar el catálogo en segundo plano cuando se abre Configurar o hay filtros activos
  useEffect(() => {
    if (session || (!showConfig && !filtersActive)) {
      return;
    }
    let cancelled = false;
    setIsLoadingPreview(true);
    catalogProvider(mode, difficulty)
      .then((cards) => {
        if (!cancelled) setPreviewCatalog(cards);
      })
      .catch(() => {
        if (!cancelled) setPreviewCatalog(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [catalogProvider, difficulty, filtersActive, mode, session, showConfig]);

  const filteredPoolCount = useMemo(() => {
    if (!filtersActive || !previewCatalog) return null;
    return filterCatalog(previewCatalog, mode, settings.filters).length;
  }, [filtersActive, mode, previewCatalog, settings.filters]);

  const startNewGame = useCallback(
    async (selectedMode: GameMode, selectedDifficulty: Difficulty) => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const rawCards = await catalogProvider(
          selectedMode,
          selectedDifficulty,
        );
        const cards = hasActiveFilters(settings.filters)
          ? filterCatalog(rawCards, selectedMode, settings.filters)
          : rawCards;
        const newSession = createGameSession(cards, {
          mode: selectedMode,
          difficulty: selectedDifficulty,
          initialLives: settings.initialLives,
          targetScore: settings.targetScore,
          appliedFilters: settings.filters,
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
    [catalogProvider, seed, settings],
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
        const rawCards = await catalogProvider(
          selectedMode,
          selectedDifficulty,
        );
        const cards = hasActiveFilters(settings.filters)
          ? filterCatalog(rawCards, selectedMode, settings.filters)
          : rawCards;
        setSession(
          createTimedSession(
            cards,
            selectedMode,
            selectedDifficulty,
            durationSeconds,
            { seed, appliedFilters: settings.filters },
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
    [catalogProvider, seed, settings.filters],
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

  // Si hay una sala multijugador activa, delegar la vista a la capa Party
  if (mp.snapshot) {
    if (mp.snapshot.phase === 'lobby') {
      return (
        <RoomLobby
          snapshot={mp.snapshot}
          errorMessage={mp.lastError}
          onUpdateConfig={mp.updateConfig}
          onStartMatch={mp.startMatch}
          onKickPlayer={mp.kickPlayer}
          onLeave={() => {
            mp.leaveRoom();
            setShowMultiplayerModal(false);
          }}
        />
      );
    }

    if (mp.snapshot.phase === 'game_over' && mp.gameOver) {
      return (
        <PartyGameOverModal
          snapshot={mp.snapshot}
          gameOver={mp.gameOver}
          onRematch={mp.rematch}
          onLeave={() => {
            mp.leaveRoom();
            setShowMultiplayerModal(false);
          }}
        />
      );
    }

    return (
      <PartyBoard
        snapshot={mp.snapshot}
        connectionStatus={mp.status}
        lastResolution={mp.lastResolution}
        errorMessage={mp.lastError}
        onPlaceCard={mp.placeCard}
        onSkipCard={mp.skipCard}
        onSteal={mp.steal}
        onLeave={() => {
          mp.leaveRoom();
          setShowMultiplayerModal(false);
        }}
      />
    );
  }

  if (!session) {
    if (showAbout) {
      return (
        <AboutScreen manifest={manifest} onBack={() => setShowAbout(false)} />
      );
    }

    return (
      <>
        <StartScreen
          manifest={manifest}
          mode={mode}
          difficulty={difficulty}
          isLoading={isLoading}
          errorMessage={errorMessage}
          daily={dailySummary}
          settings={settings}
          filteredPoolCount={filteredPoolCount}
          onModeChange={handleModeChange}
          onDifficultyChange={setDifficulty}
          onOpenConfig={() => setShowConfig(true)}
          onStart={() => void startNewGame(mode, difficulty)}
          onStartDaily={() => void startDailyGame(mode)}
          onStartTimed={(duration) =>
            void startTimedGame(mode, difficulty, duration)
          }
          onOpenMultiplayer={() => {
            mp.clearError();
            setShowMultiplayerModal(true);
          }}
          onOpenAbout={() => setShowAbout(true)}
        />
        {showConfig && (
          <GameConfigModal
            mode={mode}
            difficulty={difficulty}
            settings={settings}
            catalog={previewCatalog}
            isLoadingCatalog={isLoadingPreview}
            onChange={setSettings}
            onClose={() => setShowConfig(false)}
          />
        )}
        {showMultiplayerModal && (
          <MultiplayerModal
            isBusy={
              mp.isCreating ||
              mp.status === 'connecting' ||
              mp.status === 'reconnecting'
            }
            errorMessage={mp.lastError}
            onCreateRoom={(nickname) => {
              void mp.createRoom(nickname, {
                category: mode,
                difficulty,
                filters: hasActiveFilters(settings.filters)
                  ? settings.filters
                  : null,
              });
            }}
            onJoinRoom={(code, nickname, asSpectator) => {
              mp.joinRoom(code, nickname, asSpectator);
            }}
            onClose={() => setShowMultiplayerModal(false)}
          />
        )}
      </>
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
