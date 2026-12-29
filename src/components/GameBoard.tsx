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
import { PosterZoomModal, type PosterZoomTarget } from './PosterZoomModal';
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
  const [zoomTarget, setZoomTarget] = useState<PosterZoomTarget | null>(null);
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
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col md:flex-row bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950">
      <GameHud
        session={session}
        onRestart={onRestart}
        onExitToMenu={onExitToMenu}
      />

      <DndContext
        sensors={sensors}
        autoScroll={{
          layoutShiftCompensation: false,
          threshold: { x: 0.15, y: 0 },
        }}
        onDragStart={(e) => {
          if (e.active.id === MYSTERY_CARD_DRAG_ID) {
            setIsDraggingCard(true);
          }
        }}
        onDragCancel={() => setIsDraggingCard(false)}
        onDragEnd={handleDragEnd}
      >
        <main className="order-1 md:order-2 flex-1 min-w-0 min-h-0 flex flex-col justify-between overflow-hidden pb-1 sm:pb-2">
          {session.currentCard && (
            <MysteryCard
              card={session.currentCard}
              lastTurn={session.lastTurn}
              onOpenZoom={() => {
                if (session.currentCard) {
                  // Sin título ni año para mantener la carta misteriosa libre de spoilers
                  setZoomTarget({ posterUrl: session.currentCard.posterUrl });
                }
              }}
              onBrokenPoster={onBrokenPoster}
            />
          )}

          <TimelineTrack
            timeline={session.timeline}
            lastTurn={session.lastTurn}
            onPlaceAt={onPlaceCard}
            onInspectCard={(card) =>
              setZoomTarget({
                posterUrl: card.posterUrl,
                title: card.title,
                year: card.year,
              })
            }
          />
        </main>

        <DragOverlay>
          {isDraggingCard && session.currentCard ? (
            <div className="h-[26dvh] max-h-48 min-h-28 aspect-[2/3] rounded-2xl border-2 border-indigo-300 bg-slate-900 shadow-2xl overflow-hidden rotate-3 opacity-95 pointer-events-none">
              <img
                src={session.currentCard.posterUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {zoomTarget && (
        <PosterZoomModal
          posterUrl={zoomTarget.posterUrl}
          title={zoomTarget.title}
          year={zoomTarget.year}
          onClose={() => setZoomTarget(null)}
        />
      )}
    </div>
  );
}
