import { useState } from 'react';
import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { GameSessionState } from '@/types/game';
import { GameHud } from './GameHud';
import { MYSTERY_CARD_DRAG_ID, MysteryCard } from './MysteryCard';
import { PosterZoomModal } from './PosterZoomModal';
import { TimelineTrack } from './TimelineTrack';

export interface GameBoardProps {
  session: GameSessionState;
  onPlaceCard: (index: number) => void;
  onBrokenPoster: () => void;
  onRestart: () => void;
  onExitToMenu: () => void;
}

export function GameBoard({
  session,
  onPlaceCard,
  onBrokenPoster,
  onRestart,
  onExitToMenu,
}: GameBoardProps) {
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [isDraggingCard, setIsDraggingCard] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 120, tolerance: 8 },
    }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    setIsDraggingCard(false);
    const overIndex = event.over?.data?.current?.index;
    if (typeof overIndex === 'number') {
      onPlaceCard(overIndex);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950">
      <GameHud
        session={session}
        onRestart={onRestart}
        onExitToMenu={onExitToMenu}
      />

      <DndContext
        sensors={sensors}
        onDragStart={(e) => {
          if (e.active.id === MYSTERY_CARD_DRAG_ID) {
            setIsDraggingCard(true);
          }
        }}
        onDragCancel={() => setIsDraggingCard(false)}
        onDragEnd={handleDragEnd}
      >
        <main className="flex-1 flex flex-col justify-between pb-6">
          {session.currentCard && (
            <MysteryCard
              card={session.currentCard}
              lastTurn={session.lastTurn}
              onOpenZoom={() => setIsZoomOpen(true)}
              onBrokenPoster={onBrokenPoster}
            />
          )}

          <TimelineTrack
            timeline={session.timeline}
            lastTurn={session.lastTurn}
            onPlaceAt={onPlaceCard}
          />
        </main>

        <DragOverlay>
          {isDraggingCard && session.currentCard ? (
            <div className="w-32 sm:w-36 aspect-[2/3] rounded-2xl border-2 border-indigo-300 bg-slate-900 shadow-2xl overflow-hidden rotate-3 opacity-95 pointer-events-none">
              <img
                src={session.currentCard.posterUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {isZoomOpen && session.currentCard && (
        <PosterZoomModal
          posterUrl={session.currentCard.posterUrl}
          onClose={() => setIsZoomOpen(false)}
        />
      )}
    </div>
  );
}
