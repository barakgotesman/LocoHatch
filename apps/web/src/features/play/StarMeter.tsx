import { useRef } from 'react';
import type { CSSProperties } from 'react';
import { STAR_PATH, useMotion } from '../../components';
import { useHud } from './hudStore';
import { fillFraction, markFractions, meterLabel, STAR_METER } from './starProgress';

const PLATE_STYLE = { '--face': 'var(--color-navy)', '--label': 'var(--color-stucco)', width: STAR_METER.widthPx } as CSSProperties;

/**
 * Score and progress to the next star. A slim bar fills from 0 to the third star's score; three
 * star marks sit on it at their own thresholds. Earned stars are solid gold, unearned are hollow
 * and dashed, so the state reads by shape and not only by colour. The score is a plain number.
 * Works from the shared score in the HUD store, so co-op shows the team's score.
 */
export function StarMeter() {
  const score = useHud((s) => s.score);
  const stars = useHud((s) => s.stars);
  const thresholds = useHud((s) => s.starScores);
  const scoreRef = useRef<HTMLSpanElement>(null);
  const markRef = useRef<HTMLDivElement>(null);
  const prevStars = useRef(stars);

  useMotion(
    scoreRef,
    (gsap) => {
      if (score > 0) gsap.from(scoreRef.current, { scale: 1.35, duration: 0.35, ease: 'back.out(2)' });
    },
    [score],
  );
  // Pop only the star that has just been earned; reduced motion just swaps hollow for solid.
  useMotion(
    markRef,
    (gsap) => {
      const was = prevStars.current;
      prevStars.current = stars;
      if (stars > was) {
        gsap.from(`[data-mark="${stars - 1}"]`, { scale: STAR_METER.popFrom, duration: STAR_METER.popSec, ease: 'back.out(2)', transformOrigin: '50% 50%' });
      }
    },
    [stars],
  );

  const fractions = markFractions(thresholds);
  const fill = fillFraction(score, thresholds);
  const half = STAR_METER.starPx / 2;

  return (
    <div role="status" aria-label={meterLabel(score, stars)} className="tag flex flex-col gap-1 px-3 py-1.5 font-black tabular" style={PLATE_STYLE}>
      <span ref={scoreRef} className="inline-block origin-left text-stat leading-none">
        {score}
      </span>
      {/* The side inset keeps the third star, which sits on the bar's end, inside the plate. */}
      <div ref={markRef} className="relative" style={{ height: STAR_METER.starPx, marginInline: half }}>
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-full bg-stucco/25" style={{ height: STAR_METER.barPx }}>
          <div className="h-full rounded-full bg-gold" style={{ width: `${fill * 100}%` }} />
        </div>
        {fractions.map((f, i) => {
          const on = i < stars;
          return (
            <svg
              key={i}
              data-mark={i}
              viewBox="0 0 32 32"
              width={STAR_METER.starPx}
              height={STAR_METER.starPx}
              className="absolute top-0 overflow-visible"
              style={{ left: `calc(${f * 100}% - ${half}px)` }}
              aria-hidden
            >
              {on ? (
                <path d={STAR_PATH} fill="#f4b23e" stroke="var(--color-navy-deep)" strokeWidth="2.5" strokeLinejoin="round" />
              ) : (
                <path d={STAR_PATH} fill="var(--color-navy)" stroke="var(--color-stucco)" strokeWidth="2.5" strokeLinejoin="round" strokeDasharray="3.2 2.6" />
              )}
            </svg>
          );
        })}
      </div>
    </div>
  );
}
