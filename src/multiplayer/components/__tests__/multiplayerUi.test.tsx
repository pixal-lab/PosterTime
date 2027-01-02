import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  MultiplayerModal,
  PartyBoard,
  PartyGameOverModal,
  RoomLobby,
} from '@/multiplayer/components';
import {
  DEFAULT_ROOM_CONFIG,
  type RoomSnapshotPublic,
} from '@/multiplayer/protocol/messages';

function makeSnapshot(
  overrides: Partial<RoomSnapshotPublic> = {},
): RoomSnapshotPublic {
  return {
    roomCode: 'ABCD',
    phase: 'lobby',
    config: DEFAULT_ROOM_CONFIG,
    hostId: 'p1',
    players: [
      {
        id: 'p1',
        displayName: 'Alice',
        authKind: 'guest',
        isHost: true,
        connected: true,
        score: 0,
        tokens: 3,
        timeline: [
          {
            id: 'c1',
            title: 'Matrix',
            originalTitle: 'The Matrix',
            year: 1999,
            posterUrl: 'https://example.com/matrix.jpg',
            genres: ['Acción'],
            externalUrl: 'https://example.com/1',
          },
        ],
        turnOrderIndex: 0,
      },
      {
        id: 'p2',
        displayName: 'Bob',
        authKind: 'guest',
        isHost: false,
        connected: true,
        score: 0,
        tokens: 3,
        timeline: [
          {
            id: 'c2',
            title: 'Inception',
            originalTitle: 'Inception',
            year: 2010,
            posterUrl: 'https://example.com/inception.jpg',
            genres: ['Ciencia ficción'],
            externalUrl: 'https://example.com/2',
          },
        ],
        turnOrderIndex: 1,
      },
    ],
    spectators: [],
    party: null,
    standings: [
      { playerId: 'p1', displayName: 'Alice', score: 0, tokens: 3, rank: 1 },
      { playerId: 'p2', displayName: 'Bob', score: 0, tokens: 3, rank: 1 },
    ],
    winnerIds: [],
    you: { playerId: 'p1', role: 'player', sessionToken: 'tok_12345678' },
    serverTime: Date.now(),
    ...overrides,
  };
}

describe('multiplayer UI components', () => {
  it('MultiplayerModal submits create and join flows', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    const onJoin = vi.fn();

    render(
      <MultiplayerModal
        isBusy={false}
        errorMessage={null}
        onCreateRoom={onCreate}
        onJoinRoom={onJoin}
        onClose={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText('Tu apodo'), 'Sofía');
    await user.click(screen.getByRole('button', { name: /Crear sala nueva/i }));
    expect(onCreate).toHaveBeenCalledWith('Sofía');

    await user.click(screen.getByRole('button', { name: /Unirse/i }));
    await user.type(screen.getByLabelText('Código de sala'), 'xy99');
    await user.click(screen.getByLabelText(/Entrar como espectador/i));
    await user.click(screen.getByRole('button', { name: /Entrar a XY99/i }));
    expect(onJoin).toHaveBeenCalledWith('XY99', 'Sofía', true);
  });

  it('RoomLobby allows host to start and update config', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    const onUpdateConfig = vi.fn();

    render(
      <RoomLobby
        snapshot={makeSnapshot()}
        errorMessage={null}
        onUpdateConfig={onUpdateConfig}
        onStartMatch={onStart}
        onKickPlayer={vi.fn()}
        onLeave={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Anime' }));
    expect(onUpdateConfig).toHaveBeenCalledWith({ category: 'anime' });

    await user.click(screen.getByRole('button', { name: /Iniciar partida/i }));
    expect(onStart).toHaveBeenCalled();
  });

  it('PartyBoard lets active player place/skip and rivals steal during steal_window', async () => {
    const user = userEvent.setup();
    const onPlace = vi.fn();
    const onSkip = vi.fn();
    const onSteal = vi.fn();

    const activeSnapshot = makeSnapshot({
      phase: 'playing',
      party: {
        subPhase: 'waiting_placement',
        activePlayerId: 'p1',
        turnNumber: 1,
        currentCard: { id: 'm1', posterUrl: 'https://example.com/m1.jpg' },
        deckRemaining: 10,
        turnEndsAt: Date.now() + 25_000,
        stealEndsAt: null,
        stealClaim: null,
        lastResolution: null,
        pendingPlacementSubmitted: false,
      },
    });

    const { rerender } = render(
      <PartyBoard
        snapshot={activeSnapshot}
        connectionStatus="connected"
        lastResolution={null}
        errorMessage={null}
        onPlaceCard={onPlace}
        onSkipCard={onSkip}
        onSteal={onSteal}
        onLeave={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Saltar carta/i }));
    expect(onSkip).toHaveBeenCalled();

    const placeButtons = screen.getAllByRole('button', { name: 'Aquí' });
    await user.click(placeButtons[1]);
    expect(onPlace).toHaveBeenCalledWith(1);

    // Rerender as rival p2 during steal_window
    const stealSnapshot = makeSnapshot({
      phase: 'playing',
      you: { playerId: 'p2', role: 'player', sessionToken: 'tok_bob12345' },
      party: {
        subPhase: 'steal_window',
        activePlayerId: 'p1',
        turnNumber: 1,
        currentCard: { id: 'm1', posterUrl: 'https://example.com/m1.jpg' },
        deckRemaining: 10,
        turnEndsAt: null,
        stealEndsAt: Date.now() + 6000,
        stealClaim: null,
        lastResolution: null,
        pendingPlacementSubmitted: true,
      },
    });

    rerender(
      <PartyBoard
        snapshot={stealSnapshot}
        connectionStatus="connected"
        lastResolution={null}
        errorMessage={null}
        onPlaceCard={onPlace}
        onSkipCard={onSkip}
        onSteal={onSteal}
        onLeave={vi.fn()}
      />,
    );

    const stealButtons = screen.getAllByRole('button', { name: 'Robar' });
    await user.click(stealButtons[0]);
    expect(onSteal).toHaveBeenCalledWith(0);
  });

  it('PartyGameOverModal displays standings and rematch button for host', async () => {
    const user = userEvent.setup();
    const onRematch = vi.fn();

    render(
      <PartyGameOverModal
        snapshot={makeSnapshot({ phase: 'game_over' })}
        gameOver={{
          winnerIds: ['p1'],
          standings: [
            { playerId: 'p1', displayName: 'Alice', score: 10, tokens: 2, rank: 1 },
            { playerId: 'p2', displayName: 'Bob', score: 7, tokens: 1, rank: 2 },
          ],
          reason: 'target_reached',
        }}
        onRematch={onRematch}
        onLeave={vi.fn()}
      />,
    );

    expect(screen.getByText('Fin de la partida')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Revancha/i }));
    expect(onRematch).toHaveBeenCalled();
  });
});
