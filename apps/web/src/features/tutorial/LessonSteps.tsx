import { useEffect, useState } from 'react';
import type { IntroStep } from '@loco/shared';
import { ITEM_ICON, STATION_ICON } from './icons';

/** How long the hand spends on a tap step, in ms. Presentation timing only, not a game rule. */
const TAP_MS = 1100;
/** How long a chop or wait bar takes to fill, in ms. */
const WORK_MS = 2000;
/** Pause after the last step before the loop restarts, in ms. */
const REST_MS = 900;
/** Vertical centre of a tile inside its column: badge headroom (14 px) + half a 64 px tile. */
const TILE_CENTER_PX = 46;

/**
 * Time a step stays active in the animation.
 * @param step - the step
 * @returns milliseconds
 */
function stepMs(step: IntroStep): number {
  return step.action === 'tap' ? TAP_MS : WORK_MS;
}

/**
 * The bar under a chop or wait step, paired with an icon (chef or hourglass) so the meaning
 * never rests on color.
 * @param props.step - the step
 * @param props.fill - 'empty', 'full', or 'filling' (animated)
 */
function WorkBar({ step, fill }: { step: IntroStep; fill: 'empty' | 'full' | 'filling' }) {
  const chop = step.action === 'chop';
  return (
    <div className="flex h-5 w-16 items-center gap-1">
      <span className={`text-sm leading-none ${chop && fill === 'filling' ? 'intro-chop' : ''}`} aria-hidden>
        {chop ? '🧑‍🍳' : '⏳'}
      </span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/20">
        {fill !== 'empty' && (
          <div
            className={`h-full w-full rounded-full ${chop ? 'bg-lime-300' : 'bg-amber-300'} ${fill === 'filling' ? 'intro-fill' : ''}`}
            style={fill === 'filling' ? { animationDuration: `${WORK_MS}ms` } : undefined}
          />
        )}
      </div>
    </div>
  );
}

/**
 * One station tile: the station (or what sits on it), the item the chef carries in as a badge,
 * and the bar for chop and wait steps.
 * @param props.step - the step
 * @param props.state - before, during or after its turn in the animation
 * @param props.reduced - draw statically (reduced motion)
 */
function StepTile({ step, state, reduced }: { step: IntroStep; state: 'todo' | 'active' | 'done'; reduced: boolean }) {
  const station = STATION_ICON[step.station];
  const work = step.action !== 'tap';
  const fill = reduced || state === 'done' ? 'full' : state === 'active' ? 'filling' : 'empty';
  return (
    <div className="flex flex-col items-center">
      <div
        className={`relative mt-3.5 grid h-16 w-16 place-items-center rounded-2xl border-2 shadow-lg transition-transform duration-200 ${station.tint} ${
          state === 'active' && !reduced ? 'scale-105 border-white' : 'border-white/25'
        }`}
      >
        <span className="text-4xl leading-none">{step.item ? ITEM_ICON[step.item] : station.icon}</span>
        {/* With an item on top, the station shrinks to a corner mark so both stay readable. */}
        {step.item && <span className="absolute bottom-0.5 left-1 text-sm leading-none">{station.icon}</span>}
        {step.holding && (
          <span className="absolute -right-3 -top-3.5 grid h-8 w-8 place-items-center rounded-full bg-white text-lg shadow ring-2 ring-amber-400">
            {ITEM_ICON[step.holding]}
          </span>
        )}
      </div>
      <div className="mt-1.5 h-5">{work && <WorkBar step={step} fill={fill} />}</div>
      {/* Reduced motion: a still hand under each tap step replaces the moving one. */}
      {reduced && <span className="mt-0.5 text-2xl leading-none opacity-80" aria-hidden>{step.action === 'tap' ? '👆' : ''}</span>}
    </div>
  );
}

/**
 * A lesson's steps in one row, joined by arrows, with a ghost hand that taps each step in
 * order and loops. With reduced motion everything is drawn at once and nothing moves.
 * @param props.steps - the lesson steps (at most four)
 * @param props.reduced - whether to skip animation
 */
export function LessonSteps({ steps, reduced }: { steps: IntroStep[]; reduced: boolean }) {
  const [active, setActive] = useState(0);
  // Bumped on every loop so the hand and bars restart even when `active` lands on the same value.
  const [loop, setLoop] = useState(0);
  const n = steps.length;

  useEffect(() => {
    if (reduced || n === 0) return;
    const current = steps[active];
    if (!current) return;
    const last = active >= n - 1;
    const timer = setTimeout(
      () => {
        if (last) {
          setActive(0);
          setLoop((l) => l + 1);
        } else {
          setActive(active + 1);
        }
      },
      stepMs(current) + (last ? REST_MS : 0),
    );
    return () => clearTimeout(timer);
  }, [active, loop, n, reduced, steps]);

  const current = steps[active];
  return (
    <div className={`relative grid w-full ${reduced ? 'pb-1' : 'pb-11'}`} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
      {steps.map((s, i) => (
        <StepTile key={`${loop}-${i}`} step={s} reduced={reduced} state={i < active ? 'done' : i === active ? 'active' : 'todo'} />
      ))}
      {/* Arrows sit on the column boundaries, level with the tile centres. */}
      {steps.slice(1).map((_, i) => (
        <span
          key={`arrow-${i}`}
          aria-hidden
          className="absolute -translate-x-1/2 -translate-y-1/2 text-xl font-black text-white/70"
          style={{ left: `${((i + 1) / n) * 100}%`, top: TILE_CENTER_PX }}
        >
          ›
        </span>
      ))}
      {!reduced && current && (
        <div
          className="intro-hand pointer-events-none absolute"
          style={{ left: `${((active + 0.5) / n) * 100}%`, top: TILE_CENTER_PX }}
          aria-hidden
        >
          {/* The fingertip of the upward hand lands on the tile centre. */}
          <span
            key={`${loop}-${active}`}
            className={`absolute left-0 top-0 block text-4xl leading-none ${
              current.action === 'tap' ? 'intro-tap' : 'intro-lift'
            }`}
            style={{ filter: 'grayscale(1) brightness(2.2) drop-shadow(0 2px 6px rgba(0,0,0,0.6))', opacity: 0.9 }}
          >
            👆
          </span>
        </div>
      )}
    </div>
  );
}
