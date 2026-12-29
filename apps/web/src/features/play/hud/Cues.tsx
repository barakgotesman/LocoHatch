import { useEffect, useRef, useState } from 'react';
import { Icon, useMotion } from '../../../components';
import { useHud } from '../../../rendering/hudStore';
import type { Pop } from '../../../rendering/hudStore';

/** How long the "orders incoming" cue stays on screen. Presentation only. */
const WAVE_CUE_MS = 3000;

/**
 * Cue shown above the rail just before a burst of orders: three stacked chevrons pointing down at
 * the rail that bounce in turn. The shape and the motion carry the meaning (not colour), and under
 * reduced motion the global rule freezes the bounce but the chevrons still show.
 */
export function WaveCue() {
  const pulse = useHud((s) => s.wavePulse);
  const [shownFor, setShownFor] = useState(0);
  useEffect(() => {
    if (pulse === 0) return;
    setShownFor(pulse);
    const t = setTimeout(() => setShownFor(0), WAVE_CUE_MS);
    return () => clearTimeout(t);
  }, [pulse]);
  if (shownFor === 0) return null;
  return (
    <div key={shownFor} className="wave-cue pointer-events-none absolute inset-x-0 top-full flex justify-center" aria-hidden="true">
      <svg width="44" height="40" viewBox="0 0 44 40" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className="text-amber-300 drop-shadow">
        <path className="wave-chevron" d="M8 4 L22 14 L36 4" />
        <path className="wave-chevron" style={{ animationDelay: '120ms' }} d="M8 15 L22 25 L36 15" />
        <path className="wave-chevron" style={{ animationDelay: '240ms' }} d="M8 26 L22 36 L36 26" />
      </svg>
    </div>
  );
}

/** Rotation that turns the right-pointing chevron towards each turn direction. */
const LEAN_ROTATION = { right: 0, down: 90, left: 180, up: 270 } as const;

/**
 * Cue for a coming truck turn: a truck with a chevron pointing the way things will slide. The
 * shape and direction carry the meaning (not colour); the truck rocks while it shows, and under
 * reduced motion the global rule freezes the rock but the icon still shows.
 */
export function TruckCue() {
  const dir = useHud((s) => s.truckLean);
  if (!dir) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-full flex justify-center" role="status" aria-label={`The truck is turning ${dir}`}>
      <div className="flex h-11 items-center gap-1 rounded-full bg-navy px-3 text-stucco">
        <Icon name="truck" className="truck-rock size-7" />
        <span className="inline-flex text-gold" style={{ transform: `rotate(${LEAN_ROTATION[dir]}deg)` }}>
          <Icon name="chevron" className="size-6" />
        </span>
      </div>
    </div>
  );
}

/**
 * A short-lived pop-up over the kitchen: points for a served order, or a torn slip for a customer
 * who gave up.
 * @param props.pop - what happened
 */
export function PopUp({ pop }: { pop: Pop }) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(ref, (gsap) => {
    gsap
      .timeline()
      .from(ref.current, { scale: 0.3, opacity: 0, duration: 0.25, ease: 'back.out(2.4)' })
      .to(ref.current, { y: -90, duration: 0.85, ease: 'power1.in' }, 0.2)
      .to(ref.current, { opacity: 0, duration: 0.3 }, 0.75);
  });
  return (
    <div ref={ref} className="absolute inset-x-0 top-1/4 flex flex-col items-center gap-1">
      {pop.kind === 'served' ? (
        <>
          <span className="outlined text-[4.5rem] font-black leading-none text-stucco tabular">+{pop.points}</span>
          {(pop.multiplier > 1 || pop.perfect) && (
            <span className="tag flex h-10 items-center gap-1.5 pl-3 pr-5 text-stat font-black" style={{ background: 'var(--color-coral)', color: 'var(--color-navy-deep)' }}>
              {pop.multiplier > 1 && `x${pop.multiplier}`}
              {pop.perfect && <Icon name="sparkle" className="size-7" />}
            </span>
          )}
        </>
      ) : (
        <span className="grid size-20 place-items-center rounded-full bg-red text-white shadow-[0_10px_18px_-8px_rgb(17_26_51/0.8)]">
          <Icon name="lost" className="size-12" />
        </span>
      )}
    </div>
  );
}

/**
 * The 3-2-1 before a level: a numeral set in a coral sun.
 * @param props.value - whole seconds left
 */
export function Countdown({ value }: { value: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(ref, (gsap) => {
    gsap.from(ref.current, { scale: 1.7, opacity: 0, duration: 0.35, ease: 'expo.out' });
  });
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div ref={ref} className="grid size-48 place-items-center rounded-full bg-coral shadow-[0_20px_40px_-12px_rgb(17_26_51/0.7)]">
        <span className="-translate-y-2 text-giant font-black text-stucco" role="status" aria-label={`${value}`}>
          {value}
        </span>
      </div>
    </div>
  );
}
