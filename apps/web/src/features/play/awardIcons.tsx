import type { ReactNode } from 'react';
import type { AwardIcon } from '@loco/shared';
import { Icon } from '../../components';

/**
 * Award glyphs on the same 32 x 32 grid and thick-stroke style as the interface icons. They use
 * currentColor, so the card sets the colour. The flame reuses the shared glyph.
 */
const GLYPHS: Record<Exclude<AwardIcon, 'flame'>, ReactNode> = {
  // A chef's knife, blade up, over a small board line.
  knife: (
    <g fill="currentColor" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round">
      <path d="M8 22 22 5c1.5 4 1 10-3 14l-3 3Z" strokeWidth="2" />
      <path d="M6.5 24.5 12 19l2.5 2.5L9 27Z" strokeWidth="2" />
      <path d="M5 29h22" fill="none" strokeWidth="3" />
    </g>
  ),
  // Two arrows handing something across.
  handoff: (
    <g fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12h20M19 7l5 5-5 5" />
      <path d="M28 21H8M13 16l-5 5 5 5" />
    </g>
  ),
  // A four-point sparkle plus a small one.
  sparkle: (
    <g fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
      <path d="M14 3c1.2 6.5 3.5 9 10 10.5-6.5 1.5-8.8 4-10 10.5-1.2-6.5-3.5-9-10-10.5C10.5 12 12.8 9.5 14 3Z" />
      <path d="M25 19c.5 3 1.5 4 4.5 4.7-3 .7-4 1.7-4.5 4.7-.5-3-1.5-4-4.5-4.7 3-.7 4-1.7 4.5-4.7Z" />
    </g>
  ),
  // A plate seen from the side with a dome of food.
  plate: (
    <g fill="currentColor" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 20c0-6 4.5-10 10-10s10 4 10 10Z" strokeWidth="2" />
      <path d="M3 24h26" fill="none" strokeWidth="4" />
      <circle cx="16" cy="7" r="2" strokeWidth="1.5" />
    </g>
  ),
  // A service bell.
  bell: (
    <g fill="currentColor" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 22c0-6 4-10.5 10-10.5S26 16 26 22Z" strokeWidth="2" />
      <path d="M3.5 26.5h25" fill="none" strokeWidth="4" />
      <path d="M16 6.5v5" fill="none" strokeWidth="3.5" />
    </g>
  ),
  // A broom: handle, band and bristles.
  broom: (
    <g fill="currentColor" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="M24 3 15 14" fill="none" strokeWidth="3.5" />
      <path d="M11 13l8 6-4 10H5c0-6 2.5-12 6-16Z" strokeWidth="2" />
      <path d="M9 22l4 3" fill="none" stroke="var(--color-card, #fff)" strokeWidth="1.5" />
    </g>
  ),
};

/**
 * One award glyph.
 * @param props.icon - which award icon (from the award definition)
 * @param props.className - size and colour classes
 */
export function AwardGlyph({ icon, className = 'size-9' }: { icon: AwardIcon; className?: string }) {
  if (icon === 'flame') return <Icon name="flame" className={className} />;
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden>
      {GLYPHS[icon]}
    </svg>
  );
}
