import { useRef } from 'react';
import { Card, Icon, IconButton, Stars, useMotion } from '../../components';

/** How the card relates to an open party: the host starts for everybody, guests only look. */
export type StartParty = { role: 'host'; size: number } | { role: 'guest' };

/**
 * The card for the level the truck is parked at: its number on a blue enamel house plate, the
 * stars earned there and the start button.
 * @param props.level - level number as shown
 * @param props.stars - stars earned on it
 * @param props.onStart - start the level
 * @param props.party - set while a party is open: the host's Play carries a party badge and starts
 *   the level for everyone; a guest sees a read-only card, because the host decides
 */
export function StartCard({ level, stars, onStart, party }: { level: number; stars: number; onStart: () => void; party?: StartParty }) {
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
          <div className="relative ml-auto">
            {party?.role === 'guest' ? (
              // Not disabled-grey: the hourglass says "wait" even to a player who cannot see the colour change.
              <IconButton icon="hourglass" tone="navy" diameter={76} aria-label="Host decides" aria-disabled onClick={() => {}} />
            ) : (
              <IconButton icon="play" tone="primary" diameter={76} aria-label={party ? 'Start for the whole party' : 'Start level'} onClick={onStart} />
            )}
            {party?.role === 'host' && (
              <span className="tag pointer-events-none absolute -top-2 -right-2 flex min-h-8 items-center gap-1 px-2 text-label font-black" aria-hidden>
                <Icon name="together" className="size-5" />
                {party.size}
              </span>
            )}
            {party?.role === 'guest' && <Icon name="crown" className="pointer-events-none absolute -top-2 -right-1 size-6 text-gold" />}
          </div>
        </Card>
      </div>
    </div>
  );
}
