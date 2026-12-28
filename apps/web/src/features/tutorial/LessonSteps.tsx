import { useEffect, useRef, useState } from 'react';
import { Icon, useMotion } from '../../components';
import type { IconName } from '../../components';
import { pictureKey } from './frames';
import type { Frame, Load, PictureSpec } from './frames';
import { surfaceAt } from './pictures';

/** How long each part of a step is on screen, in ms. Presentation timing only, not a game rule. */
const TAP_MS = 1000;
const WORK_MS = 1700;
const RESULT_MS = 900;

/** The mark that says what kind of action a step is; shape carries it, never colour alone. */
const ACTION_ICON: Record<Frame['action'], IconName> = { tap: 'hand', chop: 'knife', wait: 'hourglass' };

/** Lookup from a picture spec to its image, once rendered. */
export type Picture = (spec: PictureSpec) => string | undefined;

/**
 * A rendered model, or an empty box of the same size while it is still being drawn.
 * @param props.src - image data URL
 * @param props.className - size and placement
 */
export function Shot({ src, className = '' }: { src: string | undefined; className?: string }) {
  return src ? <img src={src} alt="" draggable={false} className={`object-contain ${className}`} /> : <span className={`block ${className}`} />;
}

/**
 * The porthole showing what the chef is carrying.
 * @param props.load - carried thing, or null for empty hands
 * @param props.picture - image lookup
 * @param props.small - corner badge size
 */
function Hands({ load, picture, small = false }: { load: Load | null; picture: Picture; small?: boolean }) {
  return (
    <div
      className={`grid place-items-center rounded-full border-2 ${small ? 'size-12' : 'size-[4.5rem]'} ${
        load ? 'border-solid border-coral bg-stucco shadow-[0_8px_14px_-8px_rgb(17_26_51/0.8)]' : 'border-dashed border-stucco/70'
      }`}
    >
      {load ? <Shot src={picture({ kind: 'load', load })} className="size-[88%]" /> : <Icon name="chefCircle" className="size-1/2 text-stucco/70" />}
    </div>
  );
}

/**
 * One step on the big stage: the chef acts (finger tap, knife or hourglass), the item moves
 * between hand and station, and the station shows the result.
 * @param props.frame - before and after
 * @param props.picture - image lookup
 * @param props.done - show the result half
 */
function Stage({ frame, picture, done }: { frame: Frame; picture: Picture; done: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const work = frame.action !== 'tap';
  const now = done ? frame.after : frame.before;
  const top = `${surfaceAt(frame.station)}%`;
  // Setting something down sends it to the station; taking it brings it to the hand.
  const gives = frame.before.hand !== null && frame.after.hand === null;
  const takes = frame.after.hand !== null;
  const flying = gives ? frame.before.hand : takes ? frame.after.hand : null;

  // Entrance of this step: the ghost finger arrives and presses.
  useMotion(
    root,
    (gsap) => {
      if (work) return;
      gsap
        .timeline()
        .fromTo('[data-finger]', { x: 44, y: 56, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: 0.45, ease: 'power3.out' })
        .to('[data-finger]', { scale: 0.82, duration: 0.14 }, 0.5)
        .fromTo('[data-ring]', { scale: 0.3, opacity: 0.9 }, { scale: 1.9, opacity: 0, duration: 0.55, ease: 'power2.out' }, 0.58)
        .to('[data-finger]', { scale: 1, duration: 0.25, ease: 'back.out(3)' }, 0.66);
    },
    [],
  );

  // The outcome: the item travels, the station pops.
  useMotion(
    root,
    (gsap) => {
      if (!done) {
        if (work) {
          gsap.fromTo('[data-bar]', { scaleX: 0 }, { scaleX: 1, duration: WORK_MS / 1000, ease: 'none' });
          gsap.to('[data-tool]', { rotation: frame.action === 'chop' ? -28 : 180, duration: frame.action === 'chop' ? 0.16 : 0.8, yoyo: true, repeat: -1 });
        }
        return;
      }
      gsap.fromTo('[data-station]', { scale: 1.07 }, { scale: 1, duration: 0.45, ease: 'elastic.out(1, 0.5)' });
      if (!flying) return;
      const host = root.current;
      const hand = host?.querySelector<HTMLElement>('[data-hand]');
      if (!host || !hand) return;
      const box = host.getBoundingClientRect();
      const h = hand.getBoundingClientRect();
      const slot = { left: ((h.left + h.width / 2 - box.left) / box.width) * 100, top: ((h.top + h.height / 2 - box.top) / box.height) * 100 };
      const spot = { left: 50, top: surfaceAt(frame.station) };
      const [from, to] = gives ? [slot, spot] : [spot, slot];
      gsap.fromTo(
        '[data-flyer]',
        { left: `${from.left}%`, top: `${from.top}%`, opacity: 1, scale: gives ? 0.7 : 1 },
        { left: `${to.left}%`, top: `${to.top}%`, scale: gives ? 1 : 0.7, duration: 0.45, ease: 'power3.inOut', onComplete: () => void gsap.set('[data-flyer]', { opacity: 0 }) },
      );
      if (takes) gsap.from(hand.firstElementChild, { opacity: 0, scale: 0.5, duration: 0.25, delay: 0.4 });
      else gsap.from('[data-station-img]', { opacity: 0, duration: 0.15, delay: 0.35 });
    },
    [done],
  );

  return (
    <div ref={root} className="relative mx-auto aspect-square w-full max-w-[min(270px,30dvh)]">
      <div data-station className="absolute inset-0">
        {/* The plain station sits underneath, so it never blinks while the loaded one fades in. */}
        <Shot src={picture({ kind: 'station', station: frame.station, on: null })} className="absolute inset-0 size-full" />
        <div data-station-img className="absolute inset-0">
          <Shot src={picture({ kind: 'station', station: frame.station, on: now.on })} className="size-full" />
        </div>
      </div>

      {work ? (
        <div className="absolute inset-x-8 bottom-1 flex items-center gap-2.5 rounded-full bg-navy py-1.5 pl-2 pr-3 text-stucco">
          <span data-tool className="grid size-8 place-items-center">
            <Icon name={ACTION_ICON[frame.action]} className="size-7" />
          </span>
          <span className="h-3 flex-1 overflow-hidden rounded-full bg-stucco/25">
            <span data-bar className="block h-full w-full origin-left rounded-full bg-gold" />
          </span>
        </div>
      ) : (
        <div className="pointer-events-none absolute left-1/2" style={{ top }} aria-hidden>
          <span data-ring className="absolute -left-7 -top-7 size-14 rounded-full border-4 border-stucco opacity-0" />
          {!done && (
            <span data-finger className="absolute -left-3 -top-1 block">
              <Icon name="hand" className="size-16 text-stucco drop-shadow-[0_4px_6px_rgb(17_26_51/0.8)]" />
            </span>
          )}
        </div>
      )}

      <div data-hand className="absolute bottom-0 right-0 translate-x-1 translate-y-3">
        <Hands load={now.hand} picture={picture} />
      </div>

      {flying && (
        <span data-flyer className="pointer-events-none absolute size-24 -translate-x-1/2 -translate-y-1/2 opacity-0" aria-hidden>
          <Shot src={picture({ kind: 'load', load: flying })} className="size-full" />
        </span>
      )}
    </div>
  );
}

/**
 * Reduced motion: every step at once as a numbered grid of stills. Each shows the station, what is
 * in hand and which action it takes.
 * @param props.frames - the lesson's steps
 * @param props.picture - image lookup
 */
function Stills({ frames, picture }: { frames: Frame[]; picture: Picture }) {
  return (
    <ol className="m-0 grid w-full list-none grid-cols-2 [@media(max-height:720px)]:grid-cols-4 gap-2 p-0">
      {frames.map((f, i) => (
        <li key={i} className="relative rounded-2xl bg-sea">
          <Shot
            src={picture({ kind: 'station', station: f.station, on: f.action === 'tap' && f.before.hand ? f.before.on : (f.before.on ?? f.after.on) })}
            className="aspect-square w-full"
          />
          <span className="enamel absolute left-1.5 top-1.5 grid size-8 place-items-center text-[1.25rem] font-black leading-none">{i + 1}</span>
          <span className="absolute bottom-1.5 left-1.5 grid size-10 place-items-center rounded-full bg-navy text-stucco">
            <Icon name={ACTION_ICON[f.action]} className="size-6" />
          </span>
          {(f.before.hand ?? f.after.hand) && (
            <span className="absolute -right-1 top-1">
              <Hands load={f.before.hand ?? f.after.hand} picture={picture} small />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/**
 * A lesson played as a short film: one step at a time on a big stage, with a numbered rail that
 * shows where you are and lets you jump. It loops. With reduced motion all steps are stills.
 * @param props.frames - the lesson's steps (at most four)
 * @param props.picture - image lookup
 * @param props.reduced - whether to skip animation
 */
export function LessonSteps({ frames, picture, reduced }: { frames: Frame[]; picture: Picture; reduced: boolean }) {
  // `turn` changes on every step and loop, so the stage restarts even for a one-step lesson.
  const [{ step, done, turn }, setState] = useState({ step: 0, done: false, turn: 0 });
  const frame = frames[step];

  useEffect(() => {
    if (reduced || !frame) return;
    const wait = done ? RESULT_MS : frame.action === 'tap' ? TAP_MS : WORK_MS;
    const timer = setTimeout(() => setState((s) => (s.done ? { step: (s.step + 1) % frames.length, done: false, turn: s.turn + 1 } : { ...s, done: true })), wait);
    return () => clearTimeout(timer);
  }, [step, done, turn, reduced, frame, frames.length]);

  if (reduced) return <Stills frames={frames} picture={picture} />;
  if (!frame) return null;

  return (
    <div className="flex w-full flex-col items-center gap-6 [@media(max-height:720px)]:gap-2">
      <div className="w-full rounded-b-2xl rounded-t-[999px] bg-sea px-3 pb-4 pt-5 [@media(max-height:720px)]:pb-2 [@media(max-height:720px)]:pt-3">
        <Stage key={turn} frame={frame} picture={picture} done={done} />
      </div>
      <div className="flex justify-center gap-2">
        {frames.map((f, i) => {
          const spec: PictureSpec = { kind: 'station', station: f.station, on: f.before.on ?? f.after.on };
          const current = i === step;
          return (
            <button
              key={`${i}-${pictureKey(spec)}`}
              type="button"
              aria-label={`Step ${i + 1}`}
              aria-current={current ? 'step' : undefined}
              onClick={() => setState((s) => ({ step: i, done: false, turn: s.turn + 1 }))}
              className={`relative size-16 [@media(max-height:720px)]:size-11 rounded-xl border-b-[6px] p-0.5 ${current ? 'border-coral bg-stucco-shade' : 'border-transparent opacity-60'}`}
            >
              <Shot src={picture(spec)} className="size-full" />
              <span className="absolute -left-1 -top-2 text-note font-black text-navy">{i + 1}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
