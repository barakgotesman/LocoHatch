import { useEffect, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useMotion } from './motion';

/** Colour roles for non-pressable tags (HUD stats, badges). */
export type PlateTone = 'navy' | 'coral' | 'red' | 'stucco' | 'sea' | 'gold';

const PLATE_VARS: Record<PlateTone, CSSProperties> = {
  navy: { '--face': 'var(--color-navy)', '--label': 'var(--color-stucco)' } as CSSProperties,
  coral: { '--face': 'var(--color-coral)', '--label': 'var(--color-navy-deep)' } as CSSProperties,
  red: { '--face': 'var(--color-red)', '--label': '#fff' } as CSSProperties,
  stucco: { '--face': 'var(--color-stucco)', '--label': 'var(--color-navy)' } as CSSProperties,
  sea: { '--face': 'var(--color-sea)', '--label': '#fff' } as CSSProperties,
  gold: { '--face': 'var(--color-gold)', '--label': 'var(--color-navy-deep)' } as CSSProperties,
};

/**
 * A stat tag: icon plus a short value on a solid balcony-shaped plate, so it stays legible over
 * the busy 3D kitchen (no translucency, no blur).
 * @param props.tone - colour role
 * @param props.className - extra layout classes
 * @param props.label - accessible name for the whole tag (the value alone is meaningless)
 * @param props.children - icon and value
 */
export function Pill({ tone = 'navy', className = '', label, children }: { tone?: PlateTone; className?: string; label?: string; children: ReactNode }) {
  return (
    <div
      role={label ? 'status' : undefined}
      aria-label={label}
      className={`tag inline-flex h-11 items-center gap-2 pl-3 pr-5 text-stat font-black tabular ${className}`}
      style={PLATE_VARS[tone]}
    >
      {children}
    </div>
  );
}

/**
 * A raised panel: stucco (the default) or navy. One corner is rounded far more than the others,
 * like the corner of a White City block.
 * @param props.tone - 'stucco' or 'navy'
 * @param props.className - layout classes
 * @param props.children - content
 */
export function Card({ tone = 'stucco', className = '', children }: { tone?: 'stucco' | 'navy'; className?: string; children: ReactNode }) {
  const face = tone === 'stucco' ? 'bg-stucco text-navy' : 'bg-navy text-stucco';
  return <div className={`rounded-[14px] rounded-tr-[64px] shadow-[0_24px_40px_-16px_rgb(17_26_51/0.7)] ${face} ${className}`}>{children}</div>;
}

/**
 * Modal shell: dims the scene, moves focus into the dialog on open so keyboard and screen-reader
 * users land on its first control, and closes on Escape.
 * `placement="bottom"` slides a sheet up from the thumb zone; `center` lifts a panel in.
 * @param props.label - accessible name of the dialog
 * @param props.onClose - Escape / backdrop handler; omit for dialogs that must be answered
 * @param props.placement - where the panel sits
 * @param props.widthClass - Tailwind max-width class of the panel (default: phone width)
 * @param props.children - the panel
 */
export function Modal({
  label,
  onClose,
  placement = 'center',
  widthClass = 'max-w-sm',
  children,
}: {
  label: string;
  onClose?: () => void;
  placement?: 'center' | 'bottom';
  widthClass?: string;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Focus the first control so a keyboard or switch user can act without hunting for it.
    panel.current?.querySelector<HTMLElement>('button, [href], input')?.focus({ preventScroll: true });
    if (!onClose) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useMotion(root, (gsap) => {
    gsap.from(root.current, { backgroundColor: 'rgb(17 26 51 / 0)', duration: 0.25 });
    gsap.from(panel.current, {
      ...(placement === 'bottom' ? { yPercent: 105 } : { y: 60, scale: 0.94, opacity: 0 }),
      duration: 0.5,
      ease: 'expo.out',
    });
  });

  return (
    <div
      ref={root}
      className={`absolute inset-0 z-20 flex justify-center bg-[rgb(17_26_51/0.72)] px-4 ${placement === 'bottom' ? 'items-end' : 'items-center'}`}
      style={{ paddingTop: 'max(16px, env(safe-area-inset-top))', paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      onClick={(e) => {
        if (onClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={panel} role="dialog" aria-modal="true" aria-label={label} className={`w-full ${widthClass}`}>
        {children}
      </div>
    </div>
  );
}

/**
 * A short one-line notice (errors, "copied").
 * @param props.tone - 'red' for errors (announced assertively), 'navy' for info
 * @param props.children - icon and a few words
 */
export function Toast({ tone = 'navy', children }: { tone?: 'red' | 'navy'; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(ref, (gsap) => gsap.from(ref.current, { y: 40, opacity: 0, duration: 0.4, ease: 'back.out(1.6)' }));
  return (
    <div
      ref={ref}
      role={tone === 'red' ? 'alert' : 'status'}
      className="tag inline-flex min-h-12 items-center gap-2 pl-4 pr-7 text-label font-black"
      style={PLATE_VARS[tone]}
    >
      {children}
    </div>
  );
}
