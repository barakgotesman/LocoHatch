import { useRef } from 'react';
import type { ChefColor } from '@loco/shared';
import { Button, CHEF_LOOK, Icon, useMotion } from '../../components';

/**
 * A chef color swatch with its shape: an arched tile in the chef's colour. The selected one lifts
 * and gets a bar under it, so selection is a shape change and not only a colour change.
 * @param props.color - chef color
 * @param props.selected - highlight it
 * @param props.disabled - someone else has it
 * @param props.onPick - choose it
 */
export function Swatch({ color, selected, disabled, onPick }: { color: ChefColor; selected: boolean; disabled: boolean; onPick: () => void }) {
  const look = CHEF_LOOK[color];
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={onPick}
        disabled={disabled}
        aria-label={look.name}
        aria-pressed={selected}
        className={`press grid h-16 w-14 place-items-center rounded-t-full rounded-b-[6px] text-navy-deep transition-[translate] disabled:opacity-25 ${selected ? '-translate-y-1.5' : ''}`}
        style={{ background: look.face }}
      >
        <Icon name={look.icon} className="size-7" />
      </button>
      <span className={`h-1.5 w-10 ${selected ? 'bg-navy' : ''}`} aria-hidden />
    </div>
  );
}

/**
 * The room code on enamel street plates, one per letter, with a Share button under them. The plates
 * are plain display (each carries its own shadow); only the button is pressable, so nothing else
 * gets a button face or a second drop shadow.
 * @param props.code - the room code
 * @param props.onShare - share or copy the link
 */
export function RoomCode({ code, onShare }: { code: string; onShare: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(ref, (gsap) => {
    gsap.from('[data-tile]', { rotationX: -100, transformOrigin: '50% 0', opacity: 0, duration: 0.5, ease: 'back.out(1.8)', stagger: 0.09 });
  });
  return (
    <div ref={ref} role="group" aria-label={`Party ${code}`} className="flex flex-col items-center gap-5">
      <span className="flex gap-2" aria-hidden>
        {[...code].map((letter, i) => (
          <span key={i} data-tile className="enamel grid h-[88px] w-16 place-items-center text-[3.5rem] font-black leading-none">
            {letter}
          </span>
        ))}
      </span>
      <Button tone="secondary" icon="share" aria-label={`Share party ${code}`} onClick={onShare}>
        Share
      </Button>
    </div>
  );
}

/**
 * Three dots that rise and fall in turn: "waiting". Static under reduced motion (the hourglass
 * and the words beside it carry the meaning).
 * @param props.className - sizing and colour
 */
export function WaitingDots({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useMotion(
    ref,
    (gsap) => {
      gsap.to('[data-dot]', { y: -8, duration: 0.45, ease: 'sine.inOut', yoyo: true, repeat: -1, stagger: 0.15 });
    },
    [],
    { late: true },
  );
  return (
    <span ref={ref} className={`inline-flex items-end gap-1.5 ${className}`} aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} data-dot className="size-2.5 rounded-full bg-current" />
      ))}
    </span>
  );
}
