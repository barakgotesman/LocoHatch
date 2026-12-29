import { useEffect, useRef } from 'react';
import { Icon, IconButton, Pill, useMotion } from '../../../components';
import { useHud } from '../../../rendering/hudStore';
import { powerFeedback } from '../../../services/feedback';

/**
 * Seconds as m:ss.
 * @param sec - whole seconds
 * @returns formatted clock
 */
function clock(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/**
 * The power meter, only on levels with a generator: a bolt and one cell per power unit. Status is
 * never colour alone: the load is the NUMBER of filled cells, a warning adds a pulsing alert mark
 * and a rising tone, and a blown fuse swaps the bolt for a crossed-out one with hazard stripes.
 */
function PowerMeterBar() {
  const power = useHud((s) => s.power);
  const ref = useRef<HTMLDivElement>(null);
  const warning = Boolean(power?.warning);
  const blown = Boolean(power?.blown);

  useEffect(() => {
    if (warning) powerFeedback('warn');
  }, [warning]);

  useMotion(
    ref,
    (gsap) => {
      if (warning || blown) gsap.to(ref.current, { scale: 1.08, duration: 0.3, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    },
    [warning, blown],
    { late: true },
  );

  if (!power || !Number.isFinite(power.capacity)) return null;
  const cells = Array.from({ length: power.capacity }, (_, i) => i);
  const label = blown ? 'Power out, reset the fuse box' : warning ? 'Power nearly full' : `Power ${power.load} of ${power.capacity}`;
  return (
    <div ref={ref} role="status" aria-label={label} className="flex h-11 items-center gap-1.5 rounded-full bg-navy px-3 text-stucco">
      <Icon name={blown ? 'lost' : 'bolt'} className="size-6 shrink-0" />
      <div className="flex gap-1">
        {cells.map((i) => (
          <span
            key={i}
            className="h-4 w-2.5 rounded-[2px] border-2 border-stucco"
            style={{
              background: blown
                ? 'repeating-linear-gradient(135deg, var(--color-red) 0 3px, var(--color-navy) 3px 6px)'
                : i < power.load
                  ? 'var(--color-stucco)'
                  : 'transparent',
            }}
          />
        ))}
      </div>
      {(warning || blown) && <Icon name="alert" className="size-5 shrink-0 text-gold" />}
    </div>
  );
}

/**
 * Combo, score and clock. Each re-animates when its value changes.
 * @param props.onPause - opens the pause menu
 */
export function Corners({ onPause }: { onPause: () => void }) {
  const streak = useHud((s) => s.streak);
  const remainingSec = useHud((s) => s.remainingSec);
  const rush = useHud((s) => s.rush);
  const score = useHud((s) => s.score);
  const multiplier = Math.min(4, 1 + streak);
  const comboRef = useRef<HTMLSpanElement>(null);
  const scoreRef = useRef<HTMLSpanElement>(null);
  const clockRef = useRef<HTMLDivElement>(null);

  useMotion(
    comboRef,
    (gsap) => {
      if (multiplier > 1) gsap.from(comboRef.current, { scale: 2.2, duration: 0.4, ease: 'back.out(2)' });
    },
    [multiplier],
  );
  useMotion(
    scoreRef,
    (gsap) => {
      if (score > 0) gsap.from(scoreRef.current, { scale: 1.5, duration: 0.35, ease: 'back.out(2)' });
    },
    [score],
  );
  // Rush throbs; the tag's colour and its bolt icon change too, so motion is not the only cue.
  useMotion(
    clockRef,
    (gsap) => {
      if (rush) gsap.to(clockRef.current, { scale: 1.1, duration: 0.45, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    },
    [rush],
    { late: true },
  );

  return (
    <div className="flex w-full items-end justify-between">
      <div className="flex flex-col items-start gap-2.5">
        <Pill tone={multiplier > 1 ? 'coral' : 'stucco'} label={`Combo times ${multiplier}`}>
          <Icon name="flame" className={`size-6 ${multiplier > 1 ? '' : 'opacity-40'}`} />
          <span ref={comboRef} className="inline-block">
            x{multiplier}
          </span>
        </Pill>
        <PowerMeterBar />
        {/* A plain number: stars are shown only on the results screen. */}
        <Pill label={`Score ${score}`} className="!h-14 !text-[2.25rem]">
          <span ref={scoreRef} className="inline-block min-w-[2ch] text-center">
            {score}
          </span>
        </Pill>
      </div>
      <div className="flex flex-col items-end gap-3">
        <div ref={clockRef}>
          <Pill tone={rush ? 'red' : 'navy'} label={rush ? `Rush, ${clock(remainingSec)} left` : `${clock(remainingSec)} left`}>
            <Icon name={rush ? 'bolt' : 'clock'} className="size-6" />
            <span>{clock(remainingSec)}</span>
          </Pill>
        </div>
        <IconButton icon="pause" aria-label="Pause" diameter={64} onClick={onPause} className="pointer-events-auto" />
      </div>
    </div>
  );
}
