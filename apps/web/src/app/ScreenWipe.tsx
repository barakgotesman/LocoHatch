import { useRef } from 'react';
import { useMotion } from '../components';

const BANDS = ['bg-navy', 'bg-sea', 'bg-turquoise', 'bg-stucco', 'bg-coral', 'bg-navy'];

/**
 * The screen change: horizontal balcony bands that slide off to reveal the new screen, alternating
 * sides. Purely decorative and click-through; it does not exist under reduced motion or before
 * GSAP has loaded, so it never delays a screen.
 * @param props.screen - changes whenever a new screen is shown
 */
export function ScreenWipe({ screen }: { screen: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(
    ref,
    (gsap, root) => {
      const bands = Array.from(root.children);
      gsap.set(bands, { visibility: 'visible' });
      gsap.to(bands, {
        xPercent: (i: number) => (i % 2 ? -115 : 115),
        duration: 0.5,
        ease: 'power3.inOut',
        stagger: 0.035,
        onComplete: () => void gsap.set(bands, { visibility: 'hidden' }),
      });
    },
    [screen],
  );
  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 z-50 flex flex-col overflow-hidden" aria-hidden>
      {BANDS.map((band, i) => (
        <div key={i} className={`invisible w-[108%] flex-1 self-center ${band} ${i % 2 ? 'rounded-r-full' : 'rounded-l-full'}`} />
      ))}
    </div>
  );
}
