import { useRef } from 'react';
import { Card, IconButton, Stars, useMotion } from '../../components';

/**
 * The card for the level the truck is parked at: its number on a blue enamel house plate, the
 * stars earned there and the start button.
 * @param props.level - level number as shown
 * @param props.stars - stars earned on it
 * @param props.onStart - start the level
 */
export function StartCard({ level, stars, onStart }: { level: number; stars: number; onStart: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(ref, (gsap) => {
    gsap.from(ref.current, { yPercent: 120, duration: 0.55, ease: 'back.out(1.3)' });
    gsap.from('[data-plate]', { rotation: -18, scale: 0.6, duration: 0.5, ease: 'back.out(2.2)', delay: 0.15 });
  });
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}>
      <div ref={ref} className="pointer-events-auto w-full max-w-sm">
        <Card className="flex items-center gap-4 p-4">
          <div data-plate className="enamel grid size-[76px] shrink-0 place-items-center text-[3.25rem] font-black leading-none">
            {level}
          </div>
          <div role="img" aria-label={`${stars} of 3 stars`}>
            <Stars earned={stars} size={36} />
          </div>
          <div className="ml-auto">
            <IconButton icon="play" tone="primary" diameter={76} aria-label="Start level" onClick={onStart} />
          </div>
        </Card>
      </div>
    </div>
  );
}
