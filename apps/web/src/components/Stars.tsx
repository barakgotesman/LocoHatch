import { useRef } from 'react';
import { STAR_PATH } from './Icon';
import { useMotion } from './motion';

/**
 * Row of star slots. Earned stars are solid two-tone gold; empty slots are a hollow dashed
 * outline, so the count reads by shape and not only by colour.
 * @param props.earned - stars earned
 * @param props.max - number of slots (default 3)
 * @param props.size - star size in px
 * @param props.land - drop earned stars in one by one (results screen)
 * @param props.delayMs - when `land`, wait this long before the first star
 * @param props.stepMs - when `land`, gap between stars
 * @param props.arc - lift and enlarge the middle star, like a rising sun (results screen)
 */
export function Stars({
  earned,
  max = 3,
  size = 32,
  land = false,
  delayMs = 0,
  stepMs = 380,
  arc = false,
}: {
  earned: number;
  max?: number;
  size?: number;
  land?: boolean;
  delayMs?: number;
  stepMs?: number;
  arc?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(
    ref,
    (gsap) => {
      if (!land || earned === 0) return;
      gsap.from('[data-star="on"]', {
        scale: 3,
        rotation: -40,
        opacity: 0,
        transformOrigin: '50% 50%',
        duration: 0.45,
        ease: 'back.out(1.7)',
        delay: delayMs / 1000,
        stagger: stepMs / 1000,
      });
    },
    [land, earned],
  );
  return (
    <div ref={ref} className="flex items-end gap-[0.3em]" role="img" aria-label={`${earned} of ${max} stars`}>
      {Array.from({ length: max }, (_, i) => {
        const on = i < earned;
        const lifted = arc && max === 3 && i === 1;
        const px = lifted ? size * 1.25 : size;
        return (
          // The lift sits on a wrapper so it never fights the star's own animated transform.
          <span key={i} className={lifted ? '-translate-y-[22%]' : ''}>
            <svg viewBox="0 0 32 32" width={px} height={px} className="block overflow-visible" data-star={on ? 'on' : 'off'} aria-hidden>
              {on ? (
                <>
                  <path d={STAR_PATH} fill="#f4b23e" />
                  {/* The right-hand facets in a darker gold, like a two-colour print. */}
                  <path d="M16 3 19.9 11.7 29.3 12.7 22.3 19 24.2 28.3 16 23.6Z" fill="#d9821a" />
                </>
              ) : (
                <path d={STAR_PATH} fill="none" stroke="currentColor" strokeOpacity="0.5" strokeWidth="2" strokeDasharray="3.2 2.6" />
              )}
            </svg>
          </span>
        );
      })}
    </div>
  );
}
