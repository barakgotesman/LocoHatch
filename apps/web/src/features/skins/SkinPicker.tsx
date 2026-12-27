import { Suspense, lazy } from 'react';
import type { ChefColor, ChefLook, SeatLook } from '@loco/shared';
import { Card, IconButton, Modal } from '../../components';

/**
 * Entry points of the skin UI. Everything that touches three.js is loaded on demand, so the Home
 * and Lobby first paint never wait for it.
 */
const SkinCarousel = lazy(async () => ({ default: (await import('./SkinCarousel')).SkinCarousel }));
const SeatLineupCanvas = lazy(async () => ({ default: (await import('./SkinStage')).SeatLineup }));

/**
 * The wardrobe: the skin carousel in a modal with a Done button. Used by Home (solo) and by the
 * Lobby (co-op), so both pick a look the same way.
 * @param props.look - current skin and hat colour
 * @param props.seat - seat colour used for the jacket (red in solo)
 * @param props.onChange - called with every change
 * @param props.onClose - close the modal
 */
export function SkinModal({ look, seat, onChange, onClose }: { look: ChefLook; seat: ChefColor; onChange: (look: ChefLook) => void; onClose: () => void }) {
  return (
    <Modal label="Chef" onClose={onClose}>
      <Card className="flex flex-col items-center gap-3 p-4">
        <Suspense fallback={<div className="h-[22rem]" />}>
          <SkinCarousel look={look} seat={seat} onChange={onChange} />
        </Suspense>
        <IconButton icon="check" tone="primary" diameter={64} aria-label="Done" onClick={onClose} />
      </Card>
    </Modal>
  );
}

/**
 * The four chefs of the lobby, drawn by one shared canvas laid over the four seat windows. The
 * canvas is as wide as the seat row and reaches above it so tall hats are not clipped, and stops 2rem above the bottom so the seat footer stays clear; it never
 * takes pointer events.
 * @param props.looks - the look of each of the four seats, or null for an empty seat
 */
export function SeatLineup({ looks }: { looks: (SeatLook | null)[] }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 -top-10 bottom-8" aria-hidden>
      <Suspense fallback={null}>
        <SeatLineupCanvas looks={looks} />
      </Suspense>
    </div>
  );
}
