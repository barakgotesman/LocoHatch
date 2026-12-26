import { useEffect, useState } from 'react';
import { Button, Card, Icon, IconButton, Modal, Pill, Stars } from '../../components';

/** What the results screen shows. All values come from the engine's level-end data. */
export interface ResultData {
  score: number;
  stars: number;
  /** Points to the next star, or null when all three are earned. */
  gap: number | null;
  /** True when this run beat the saved best. */
  best: boolean;
}

/** Wait before the first star lands, then the gap between stars (ms). Presentation timing only. */
const STAR_DELAY = 350;
const STAR_STEP = 380;
const COUNT_MS = 1100;

/**
 * Count a number up from 0 over a fixed time, starting after a delay. Reduced-motion users get the
 * final number straight away. Display-only: the score itself is already final.
 * @param target - final value
 * @param delayMs - wait before counting
 * @returns the value to show now
 */
function useCountUp(target: number, delayMs: number): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return;
    }
    let raf = 0;
    let start = 0;
    const tick = (now: number): void => {
      if (start === 0) start = now;
      const t = Math.min(1, (now - start) / COUNT_MS);
      // Ease-out: fast at first, settles on the last digits like a slot counter.
      setValue(Math.round(target * (1 - (1 - t) ** 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    const timer = setTimeout(() => {
      raf = requestAnimationFrame(tick);
    }, delayMs);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [target, delayMs]);
  return value;
}

/**
 * End-of-level receipt: stars stamped in one by one, the score counting up, a "new best" badge,
 * how far the next star is, and Again / Map keys in the thumb zone.
 * @param props.result - score, stars, gap and best flag
 * @param props.onAgain - replay the level
 * @param props.onMap - back out to the map
 */
export function ResultsScreen({ result, onAgain, onMap }: { result: ResultData; onAgain: () => void; onMap: () => void }) {
  const score = useCountUp(result.score, STAR_DELAY);
  // The badges wait for the last star to land, so the stars get the spotlight first.
  const afterStars = STAR_DELAY + Math.max(1, result.stars) * STAR_STEP;
  return (
    <Modal label="Results">
      <Card tone="paper" className="relative flex flex-col items-center gap-4 px-5 pb-6 pt-12">
        {/* Ribbon banner across the top edge: a swallow-tailed strip carrying a glyph (check, or a
            sad face when no star was earned), so the outcome reads by icon and not by colour. */}
        <div className="absolute -top-7 left-1/2 w-60 -translate-x-1/2 animate-pop-in">
          <svg viewBox="0 0 240 60" className="w-full" aria-hidden>
            <path d="M2 8h236l-18 20 18 20H2l18-20Z" transform="translate(0 4)" fill="#1b1433" stroke="#1b1433" strokeWidth="6" strokeLinejoin="round" />
            <path d="M2 8h236l-18 20 18 20H2l18-20Z" fill="var(--color-accent)" stroke="#1b1433" strokeWidth="5" strokeLinejoin="round" />
          </svg>
          <Icon name={result.stars > 0 ? 'check' : 'sad'} className="absolute left-1/2 top-[6px] size-9 -translate-x-1/2 text-paper" />
        </div>
        <div className="text-ink-soft">
          <Stars earned={result.stars} size={78} land delayMs={STAR_DELAY} stepMs={STAR_STEP} arc />
        </div>

        <div className="ink-stroke-sm tabular text-[4.25rem] leading-none text-primary" aria-label={`Score ${result.score}`}>
          {score}
        </div>

        <div className="flex min-h-11 flex-wrap items-center justify-center gap-2.5">
          {result.best && (
            <div className="animate-pop-in" style={{ animationDelay: `${afterStars}ms` }}>
              <Pill tone="accent" label="New best">
                <Icon name="crown" className="size-6" />
                <span>New best</span>
              </Pill>
            </div>
          )}
          {result.gap !== null && (
            <div className="animate-pop-in" style={{ animationDelay: `${afterStars + 120}ms` }}>
              <Pill tone="night" label={`${result.gap} points to the next star`}>
                <span>{result.gap}</span>
                <Icon name="next" className="size-5" />
                <Icon name="star" className="size-6 text-primary" />
              </Pill>
            </div>
          )}
        </div>

        <div className="mt-1 flex w-full items-center gap-3">
          <Button tone="primary" size="lg" icon="restart" className="flex-1" aria-label="Again" onClick={onAgain}>
            Again
          </Button>
          <IconButton icon="map" tone="truck" aria-label="Map" diameter={64} onClick={onMap} />
        </div>
      </Card>
    </Modal>
  );
}
