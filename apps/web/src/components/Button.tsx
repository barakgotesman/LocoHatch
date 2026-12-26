import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { Icon } from './Icon';
import type { IconName } from './Icon';

/** Colour roles a pressable control can take. One primary per screen. */
export type Tone = 'primary' | 'secondary' | 'danger' | 'truck' | 'good' | 'accent';

/**
 * Face, edge and label colour per tone. Fed to the `.toy` class through CSS variables, so the
 * press-down and outline behaviour lives in one place (index.css) for every variant.
 */
export const TONE_VARS: Record<Tone, CSSProperties> = {
  primary: { '--face': 'var(--color-primary)', '--edge': 'var(--color-primary-edge)', '--label': 'var(--color-ink)' } as CSSProperties,
  secondary: { '--face': 'var(--color-paper)', '--edge': 'var(--color-paper-shade)', '--label': 'var(--color-ink)' } as CSSProperties,
  danger: { '--face': 'var(--color-danger)', '--edge': 'var(--color-danger-edge)', '--label': '#fff' } as CSSProperties,
  truck: { '--face': 'var(--color-truck)', '--edge': 'var(--color-truck-edge)', '--label': '#fff' } as CSSProperties,
  good: { '--face': 'var(--color-good)', '--edge': 'var(--color-good-edge)', '--label': 'var(--color-ink)' } as CSSProperties,
  accent: { '--face': 'var(--color-accent)', '--edge': 'var(--color-accent-edge)', '--label': '#fff' } as CSSProperties,
};

type Size = 'md' | 'lg' | 'xl';

/** Height, padding, label size and edge depth per size. Every size clears the 44 pt touch minimum. */
const SIZE: Record<Size, { cls: string; depth: string; icon: string }> = {
  md: { cls: 'min-h-14 px-5 text-label gap-2', depth: '5px', icon: 'size-6' },
  lg: { cls: 'min-h-16 px-6 text-[1.5rem] leading-none gap-2.5', depth: '6px', icon: 'size-7' },
  xl: { cls: 'min-h-20 px-8 text-[2rem] leading-none gap-3', depth: '7px', icon: 'size-9' },
};

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  tone?: Tone;
  size?: Size;
  /** Glyph shown before the label. */
  icon?: IconName;
  /** Stretch to the parent's width. */
  block?: boolean;
  children?: ReactNode;
}

/**
 * The chunky "toy key" button: thick ink outline, solid bottom edge, and a press that pushes the
 * face down onto the edge. Labels stay to a word or two (spec text budget); the icon carries the
 * meaning for players who do not read the word.
 * @param props - ButtonProps plus any native button attribute (aria-label, disabled, ...)
 */
export function Button({ tone = 'secondary', size = 'md', icon, block = false, className = '', style, children, type = 'button', ...rest }: ButtonProps) {
  const s = SIZE[size];
  return (
    <button
      type={type}
      className={`toy inline-flex select-none items-center justify-center rounded-toy font-display ${s.cls} ${block ? 'w-full' : ''} ${className}`}
      style={{ ...TONE_VARS[tone], '--depth': s.depth, ...style } as CSSProperties}
      {...rest}
    >
      {icon && <Icon name={icon} className={s.icon} />}
      {children !== undefined && <span className="translate-y-px">{children}</span>}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconName;
  /** Required: an icon-only control has no visible words, so it must carry an accessible name. */
  'aria-label': string;
  tone?: Tone;
  /** Diameter in px; at least 48 so it clears the 44 pt touch target with room to spare. */
  diameter?: number;
}

/**
 * Round icon-only toy button (pause, back, sound). Same press physics as Button.
 * @param props - IconButtonProps plus any native button attribute
 */
export function IconButton({ icon, tone = 'secondary', diameter = 56, className = '', style, type = 'button', ...rest }: IconButtonProps) {
  const depth = diameter >= 72 ? '7px' : '5px';
  return (
    <button
      type={type}
      className={`toy grid shrink-0 select-none place-items-center rounded-full ${className}`}
      style={{ ...TONE_VARS[tone], '--depth': depth, width: diameter, height: diameter, ...style } as CSSProperties}
      {...rest}
    >
      <Icon name={icon} className="size-[52%]" />
    </button>
  );
}
