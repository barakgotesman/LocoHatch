import { useEffect, useRef, useState } from 'react';
import type { AwardResult, SeatLook } from '@loco/shared';
import { Button, Card, Icon, IconButton, Modal, motion, Pill, Stars, useMotion } from '../../components';
import { AwardStrip } from './AwardStrip';

/** What the results screen shows. All values come from the engine's level-end data. */
export interface ResultData {
  score: number;
  stars: number;
  /** Points to the next star, or null when all three are earned. */
  gap: number | null;
  /** True when this run beat the saved best. */
  best: boolean;
  /** Awards decided by the engine (server in co-op); absent or empty shows nothing. */
  awards?: readonly AwardResult[];
}

/** Wait before the first star lands, then the gap between stars (ms). Presentation timing only. */
const STAR_DELAY = 500;
const STAR_STEP = 380;
const COUNT_MS = 1100;

/**
 * Count a number up from 0 over a fixed time, starting after a delay. Without motion the final
 * number shows straight away. Display-only: the score itself is already final.
 * @param target - final value
 * @param delayMs - wait before counting
 * @returns the value to show now
 */
function useCountUp(target: number, delayMs: number): number {
  const [value, setValue] = useState(() => (motion() ? 0 : target));
  useEffect(() => {
    const gsap = motion();
    if (!gsap) {
      setValue(target);
      return;
    }
    const counter = { n: 0 };
    const tween = gsap.to(counter, {
      n: target,
      delay: delayMs / 1000,
      duration: COUNT_MS / 1000,
      ease: 'power3.out',
      onUpdate: () => setValue(Math.round(counter.n)),
    });
    return () => void tween.kill();
  }, [target, delayMs]);
  return value;
}

/**
 * End-of-level poster: the sun rises behind the stars, they drop in one by one, the score counts
 * up, then the badges, with Again / Map keys in the thumb zone. A run with no star gets a plain
 * awning, no sun and a torn order slip, so the outcome reads by shape and not only by colour.
 * @param props.result - score, stars, gap, best flag and awards
 * @param props.looks - seat looks, to colour each award by its winner
 * @param props.onAgain - replay the level
 * @param props.onMap - back out to the map
 */
export function ResultsScreen({
  result,
  looks,
  onAgain,
  onMap,
}: {
  result: ResultData;
  looks?: readonly SeatLook[];
  onAgain: () => void;
  onMap: () => void;
}) {
  const score = useCountUp(result.score, STAR_DELAY);
  const won = result.stars > 0;
  const hasAwards = (result.awards?.length ?? 0) > 0;
  // The badges wait for the last star to land, so the stars get the spotlight first.
  const afterStars = STAR_DELAY + Math.max(1, result.stars) * STAR_STEP;
  const ref = useRef<HTMLDivElement>(null);
  useMotion(ref, (gsap) => {
    gsap.from('[data-sun]', { yPercent: 70, duration: 0.9, ease: 'expo.out', delay: 0.15 });
    gsap.from('[data-badge]', { scale: 0, duration: 0.45, ease: 'back.out(2)', stagger: 0.12, delay: afterStars / 1000 });
    gsap.from('[data-keys] > *', { y: 30, opacity: 0, duration: 0.4, ease: 'back.out(1.5)', stagger: 0.08, delay: 0.3 });
  });
  return (
    <Modal label="Results" widthClass={hasAwards ? 'max-w-sm md:max-w-3xl' : 'max-w-sm'}>
      {/* On a short desktop window the panel scrolls instead of pushing the Again key off screen. */}
      <Card className="max-h-[calc(100dvh-2rem)] overflow-y-auto overflow-x-hidden">
        {/* Wide screens with awards: score on the left, the awards podium on the right. Phones stack everything. */}
        <div ref={ref} className={`flex flex-col items-center ${hasAwards ? 'md:grid md:grid-cols-2' : ''}`}>
          <div className={`awning w-full ${won ? '' : '[--stripe:var(--color-navy)]'} ${hasAwards ? 'md:col-span-2' : ''}`} aria-hidden />

          <div className={`relative flex w-full flex-col items-center overflow-hidden pt-8 ${hasAwards ? 'md:col-start-1 md:row-start-2' : ''}`}>
            <div className="relative flex h-40 w-full items-end justify-center">
              {won ? (
                <div data-sun className="absolute bottom-0 h-28 w-56 rounded-t-full bg-sunset" aria-hidden />
              ) : (
                <Icon name="lost" className="absolute top-0 size-16 text-navy/70" />
              )}
              <div className="relative pb-3">
                <Stars earned={result.stars} size={74} land delayMs={STAR_DELAY} stepMs={STAR_STEP} arc />
              </div>
            </div>
            {/* The sea line the sun rises out of. */}
            <div className={`h-3 w-full ${won ? 'bg-sea' : 'bg-navy'}`} aria-hidden />
          </div>

          <div
            className={`tabular mt-3 text-center text-[7rem] font-black leading-none ${hasAwards ? 'md:col-start-1 md:row-start-3' : ''}`}
            aria-label={`Score ${result.score}`}
          >
            {score}
          </div>

          <div className={`mt-2 flex min-h-11 flex-wrap items-center justify-center gap-2.5 px-4 ${hasAwards ? 'md:col-start-1 md:row-start-4' : ''}`}>
            {result.best && (
              <div data-badge>
                <Pill tone="gold" label="New best">
                  <Icon name="crown" className="size-6" />
                  <span>New best</span>
                </Pill>
              </div>
            )}
            {result.gap !== null && (
              <div data-badge>
                <Pill label={`${result.gap} points to the next star`}>
                  <span>+{result.gap}</span>
                  <Icon name="chevron" className="size-5" />
                  <Icon name="star" className="size-6 text-gold" />
                </Pill>
              </div>
            )}
          </div>

          <AwardStrip awards={result.awards ?? []} looks={looks} delayS={(afterStars + STAR_STEP) / 1000} />

          <div data-keys className={`mt-5 flex w-full items-center gap-3 px-5 pb-6 ${hasAwards ? 'md:col-span-2 md:row-start-5 md:mx-auto md:max-w-sm' : ''}`}>
            <div className="flex-1">
              <Button tone="primary" size="lg" icon="restart" block onClick={onAgain}>
                Again
              </Button>
            </div>
            <IconButton icon="map" tone="sea" aria-label="Map" diameter={64} onClick={onMap} />
          </div>
        </div>
      </Card>
    </Modal>
  );
}
