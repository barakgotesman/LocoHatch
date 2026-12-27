import { useImperativeHandle, useRef } from 'react';
import type { Ref } from 'react';
import { motion } from '../components';

const BANDS = ['bg-navy', 'bg-sea', 'bg-turquoise', 'bg-stucco', 'bg-coral', 'bg-navy'];
/** Where a band waits off-screen, as a percentage of its own width; alternate bands use opposite sides. */
const OFFSTAGE = 115;

/** Drives the wipe: cover the old screen, swap it, then reveal the new one. */
export interface WipeHandle {
  /**
   * Slide the bands in over the current screen.
   * @returns resolves once the screen is fully covered (at once when there is no motion)
   */
  cover: () => Promise<void>;
  /** Slide the bands off to show the screen that was swapped in under them. No-op if not covered. */
  reveal: () => void;
}

/**
 * The screen change: horizontal balcony bands that sweep in over the old screen, hold while the new
 * one is swapped in underneath, then slide off to reveal it. Purely decorative and click-through;
 * with reduced motion, or before GSAP has loaded, `cover` resolves at once and screens just
 * change, so it never delays a screen.
 * @param props.ref - handle the app uses to run the two halves
 */
export function ScreenWipe({ ref }: { ref: Ref<WipeHandle> }) {
  const root = useRef<HTMLDivElement>(null);
  const covered = useRef(false);

  useImperativeHandle(ref, () => ({
    cover: () => {
      const gsap = motion();
      const el = root.current;
      if (!gsap || !el) return Promise.resolve();
      const bands = Array.from(el.children);
      gsap.killTweensOf(bands);
      gsap.set(bands, { visibility: 'visible', xPercent: (i: number) => (i % 2 ? -OFFSTAGE : OFFSTAGE) });
      covered.current = true;
      return new Promise<void>((resolve) => {
        gsap.to(bands, { xPercent: 0, duration: 0.3, ease: 'power3.out', stagger: 0.03, onComplete: resolve });
      });
    },
    reveal: () => {
      const gsap = motion();
      const el = root.current;
      if (!gsap || !el || !covered.current) return;
      covered.current = false;
      const bands = Array.from(el.children);
      // A short hold lets the new screen mount (the 3D ones are heavy) while still hidden, so the
      // slide itself runs on a quiet main thread.
      gsap.to(bands, {
        xPercent: (i: number) => (i % 2 ? OFFSTAGE : -OFFSTAGE),
        duration: 0.45,
        delay: 0.12,
        ease: 'power3.inOut',
        stagger: 0.03,
        onComplete: () => void gsap.set(bands, { visibility: 'hidden' }),
      });
    },
  }));

  return (
    <div ref={root} className="pointer-events-none absolute inset-0 z-50 flex flex-col overflow-hidden" aria-hidden>
      {BANDS.map((band, i) => (
        <div key={i} className={`invisible w-[108%] flex-1 self-center ${band} ${i % 2 ? 'rounded-r-full' : 'rounded-l-full'}`} />
      ))}
    </div>
  );
}
