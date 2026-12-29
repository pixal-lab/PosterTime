import { useCallback, useEffect, useState } from 'react';
import manifestData from '@data/manifest.json';
import { AboutScreen } from '@/components/AboutScreen';
import { GameBoard } from '@/components/GameBoard';
import { GameOverModal } from '@/components/GameOverModal';
import { StartScreen } from '@/components/StartScreen';
import {
  createGameSession,
  discardBrokenCurrentCard,
  placeCurrentCard,
} from '@/engine/gameSession';
import {
  loadCatalog,
  preloadUpcomingPosters,
} from '@/services/catalogLoader';
import type { GameSessionState } from '@/types/game';
import type {
  CatalogManifest,
  Difficulty,
  GameMode,
  MediaCard,
} from '@/types/media';

const defaultManifest: CatalogManifest = manifestData;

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
}

export default function App({
  manifest = defaultManifest,
  catalogProvider = loadCatalog,
  enablePreload = true,
  initialLives,
  targetScore,
  seed,
}: AppProps = {}) {
  const [mode, setMode] = useState<GameMode>('movies');
  const [difficulty, setDifficulty] = useState<Difficulty>('popular');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [session, setSession] = useState<GameSessionState | null>(null);
  const [showAbout, setShowAbout] = useState(false);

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

  // Precargar silenciosamente las próximas 2 cartas mientras el jugador piensa su turno
  useEffect(() => {
    if (!enablePreload || !session || session.status !== 'playing') return;
    if (session.upcomingDeck.length > 0) {
      void preloadUpcomingPosters(session.upcomingDeck, 2);
    }
  }, [enablePreload, session]);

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
        onModeChange={setMode}
        onDifficultyChange={setDifficulty}
        onStart={() => void startNewGame(mode, difficulty)}
        onOpenAbout={() => setShowAbout(true)}
      />
    );
  }

  if (session.status === 'won' || session.status === 'lost') {
    return (
      <GameOverModal
        session={session}
        onPlayAgain={() => void startNewGame(session.mode, session.difficulty)}
        onChangeMode={() => setSession(null)}
      />
    );
  }

  return (
    <GameBoard
      session={session}
      onPlaceCard={handlePlaceCard}
      onBrokenPoster={handleBrokenPoster}
      onRestart={() => void startNewGame(session.mode, session.difficulty)}
      onExitToMenu={() => setSession(null)}
    />
  );
}
