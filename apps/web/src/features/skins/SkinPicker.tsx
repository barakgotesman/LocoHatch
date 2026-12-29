import { Suspense, lazy } from 'react';
import type { SeatLook } from '@loco/shared';

/**
 * Entry points of the skin UI. Everything that touches three.js is loaded on demand, so the Home
 * and Lobby first paint never wait for it.
 */
const SeatLineupCanvas = lazy(async () => ({ default: (await import('./SkinStage')).SeatLineup }));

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
