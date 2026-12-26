import { useEffect, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';

/** Colour roles for non-pressable plates (HUD stats, badges). */
export type PlateTone = 'night' | 'primary' | 'alert' | 'paper' | 'accent';

const PLATE_VARS: Record<PlateTone, CSSProperties> = {
  night: { '--face': 'var(--color-night-raised)', '--label': 'var(--color-paper)' } as CSSProperties,
  primary: { '--face': 'var(--color-primary)', '--label': 'var(--color-ink)' } as CSSProperties,
  alert: { '--face': 'var(--color-alert)', '--label': '#fff' } as CSSProperties,
  paper: { '--face': 'var(--color-paper)', '--label': 'var(--color-ink)' } as CSSProperties,
  accent: { '--face': 'var(--color-accent)', '--label': '#fff' } as CSSProperties,
};

/**
 * A pill-shaped stat plate: icon plus a short value. Solid face and ink outline so it stays
 * legible over the busy 3D kitchen (no translucency, no blur).
 * @param props.tone - colour role
 * @param props.className - extra layout classes
 * @param props.label - accessible name for the whole plate (the value alone is meaningless)
 * @param props.children - icon and value
 */
export function Pill({ tone = 'night', className = '', label, children }: { tone?: PlateTone; className?: string; label?: string; children: ReactNode }) {
  return (
    <div
      role={label ? 'status' : undefined}
      aria-label={label}
      className={`plate inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-stat tabular ${className}`}
      style={PLATE_VARS[tone]}
    >
      {children}
    </div>
  );
}

/**
 * A raised panel: paper (tickets, receipts) or night (menus). Outlined and edged like the buttons.
 * @param props.tone - 'paper' or 'night'
 * @param props.className - layout classes
 * @param props.children - content
 */
export function Card({ tone = 'night', className = '', children }: { tone?: 'paper' | 'night'; className?: string; children: ReactNode }) {
  const face = tone === 'paper' ? 'bg-paper text-ink' : 'bg-night-raised text-paper';
  return <div className={`rounded-sheet border-[3px] border-ink shadow-[0_8px_0_0_var(--color-ink)] ${face} ${className}`}>{children}</div>;
}

/**
 * Modal shell: dims the scene, traps nothing fancy but moves focus into the dialog on open so
 * keyboard and screen-reader users land on its first control, and closes on Escape.
 * `placement="bottom"` slides a sheet up from the thumb zone; `center` pops a panel in.
 * @param props.label - accessible name of the dialog
 * @param props.onClose - Escape / backdrop handler; omit for dialogs that must be answered
 * @param props.placement - where the panel sits
 * @param props.children - the panel
 */
export function Modal({
  label,
  onClose,
  placement = 'center',
  children,
}: {
  label: string;
  onClose?: () => void;
  placement?: 'center' | 'bottom';
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Focus the first control so a keyboard or switch user can act without hunting for it.
    ref.current?.querySelector<HTMLElement>('button, [href], input')?.focus({ preventScroll: true });
    if (!onClose) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className={`absolute inset-0 z-20 flex animate-fade-in justify-center bg-night/75 px-4 ${placement === 'bottom' ? 'items-end' : 'items-center'}`}
      style={{ paddingTop: 'max(16px, env(safe-area-inset-top))', paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      onClick={(e) => {
        if (onClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`w-full max-w-sm ${placement === 'bottom' ? 'animate-sheet-up' : 'animate-pop-in'}`}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * A short one-line notice (errors, "copied"). Pops in at the top of its container.
 * @param props.tone - 'alert' for errors (announced assertively), 'night' for info
 * @param props.children - icon and a few words
 */
export function Toast({ tone = 'night', children }: { tone?: 'alert' | 'night'; children: ReactNode }) {
  return (
    <div
      role={tone === 'alert' ? 'alert' : 'status'}
      className="plate inline-flex min-h-11 animate-pop-in items-center gap-2 rounded-full px-4 text-label"
      style={PLATE_VARS[tone]}
    >
      {children}
    </div>
  );
}
