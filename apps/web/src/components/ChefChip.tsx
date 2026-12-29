import type { ReactNode } from 'react';
import type { ChefColor } from '@loco/shared';
import { Icon } from './Icon';
import type { IconName } from './Icon';

/** Each chef color also gets its own shape, so players never tell chefs apart by color alone. */
export const CHEF_LOOK: Record<ChefColor, { face: string; icon: IconName; name: string }> = {
  red: { face: 'var(--color-chef-red)', icon: 'chefCircle', name: 'Red' },
  blue: { face: 'var(--color-chef-blue)', icon: 'chefSquare', name: 'Blue' },
  green: { face: 'var(--color-chef-green)', icon: 'chefTriangle', name: 'Green' },
  yellow: { face: 'var(--color-chef-yellow)', icon: 'chefDiamond', name: 'Yellow' },
};

/**
 * One chef chip: the seat colour with its shape, dimmed with a dashed edge while the phone is away.
 * @param props.color - seat colour
 * @param props.connected - false while the player is reconnecting
 * @param props.size - Tailwind size classes
 * @param props.children - optional overlay (a crown or tick)
 */
export function ChefChip({ color, connected, size = 'size-7', children }: { color: ChefColor; connected: boolean; size?: string; children?: ReactNode }) {
  const look = CHEF_LOOK[color];
  return (
    <span
      className={`relative grid place-items-center rounded-t-full rounded-b-[4px] text-navy-deep ${size} ${connected ? '' : 'opacity-45 outline-2 outline-dashed outline-offset-1 outline-navy-deep'}`}
      style={{ background: look.face }}
      title={look.name}
    >
      <Icon name={look.icon} className="size-[55%]" />
      {children}
    </span>
  );
}
