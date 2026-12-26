import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { Icon } from './Icon';
import type { IconName } from './Icon';

/** Colour roles a pressable control can take. One primary per screen. */
export type Tone = 'primary' | 'secondary' | 'sea' | 'navy';

/**
 * Face and label colour per tone, fed to the `.press` class through CSS variables. Every pair
 * clears 4.5:1 (coral carries navy, sea carries stucco).
 */
export const TONE_VARS: Record<Tone, CSSProperties> = {
  primary: { '--face': 'var(--color-coral)', '--label': 'var(--color-navy-deep)' } as CSSProperties,
  secondary: { '--face': 'var(--color-stucco)', '--label': 'var(--color-navy)' } as CSSProperties,
  sea: { '--face': 'var(--color-sea)', '--label': '#fff' } as CSSProperties,
  navy: { '--face': 'var(--color-navy)', '--label': 'var(--color-stucco)' } as CSSProperties,
};

type Size = 'md' | 'lg' | 'xl';

/** Height, padding and label size. Every size clears the 44 pt touch minimum. */
const SIZE: Record<Size, { cls: string; icon: string }> = {
  md: { cls: 'min-h-14 pl-5 pr-7 text-label gap-2', icon: 'size-6' },
  lg: { cls: 'min-h-16 pl-6 pr-9 text-[2rem] leading-none gap-2.5', icon: 'size-7' },
  xl: { cls: 'min-h-20 pl-7 pr-10 text-[2.75rem] leading-none gap-3', icon: 'size-9' },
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
 * The balcony button: a flat slab, square-cut on the left and fully round on the right, with a
 * thin parapet line. Labels stay to a word or two (spec text budget); the icon carries the meaning
 * for players who do not read the word.
 * @param props - ButtonProps plus any native button attribute (aria-label, disabled, ...)
 */
export function Button({ tone = 'secondary', size = 'md', icon, block = false, className = '', style, children, type = 'button', ...rest }: ButtonProps) {
  const s = SIZE[size];
  return (
    <button
      type={type}
      className={`press balcony inline-flex select-none items-center justify-center font-black uppercase tracking-wide ${s.cls} ${block ? 'w-full' : ''} ${className}`}
      style={{ ...TONE_VARS[tone], ...style }}
      {...rest}
    >
      {icon && <Icon name={icon} className={s.icon} />}
      {children !== undefined && <span className="-translate-y-px">{children}</span>}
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
 * Round porthole button (pause, back, sound).
 * @param props - IconButtonProps plus any native button attribute
 */
export function IconButton({ icon, tone = 'secondary', diameter = 56, className = '', style, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      className={`press porthole grid shrink-0 select-none place-items-center ${className}`}
      style={{ ...TONE_VARS[tone], width: diameter, height: diameter, ...style }}
      {...rest}
    >
      <Icon name={icon} className="size-[46%]" />
    </button>
  );
}
