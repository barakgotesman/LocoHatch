import type { ReactNode } from 'react';

/** Star outline shared by the Icon set and the Stars component (32 x 32 box). */
export const STAR_PATH = 'M16 3 L19.9 11.7 L29.3 12.7 L22.3 19 L24.2 28.3 L16 23.6 L7.8 28.3 L9.7 19 L2.7 12.7 L12.1 11.7Z';

/**
 * Interface glyphs, drawn for this game rather than taken from emoji, so they render the same on
 * every phone and match the flat poster look. All use currentColor, so a button's label colour
 * colours its icon too. Drawn on a 32 x 32 grid with round joins and thick strokes.
 */
const GLYPHS = {
  play: <path d="M11 7.5v17a1.5 1.5 0 0 0 2.3 1.3l12.6-8.5a1.6 1.6 0 0 0 0-2.6L13.3 6.2A1.5 1.5 0 0 0 11 7.5Z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  pause: (
    <g fill="currentColor">
      <rect x="7.5" y="6" width="6.5" height="20" rx="2.5" />
      <rect x="18" y="6" width="6.5" height="20" rx="2.5" />
    </g>
  ),
  restart: (
    <g fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M25 16a9 9 0 1 1-3.2-6.9" />
      <path d="M23.5 4.5v5.5h-5.5" />
    </g>
  ),
  home: <path d="M5 15.5 16 6l11 9.5V26a1.5 1.5 0 0 1-1.5 1.5H20V20h-8v7.5H6.5A1.5 1.5 0 0 1 5 26Z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  map: (
    <g stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round">
      <path d="M4 8.5 11 6l10 3 7-2.5v17L21 26l-10-3-7 2.5Z" fill="currentColor" fillOpacity="0.25" />
      <path d="M11 6v17M21 9v17" fill="none" />
    </g>
  ),
  soundOn: (
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 12.5h5l7-6v19l-7-6h-5Z" fill="currentColor" strokeWidth="2" />
      <path d="M21 11.5a6 6 0 0 1 0 9M24.5 8a11 11 0 0 1 0 16" fill="none" strokeWidth="3" />
    </g>
  ),
  soundOff: (
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 12.5h5l7-6v19l-7-6h-5Z" fill="currentColor" strokeWidth="2" />
      <path d="m21 12 7 8M28 12l-7 8" fill="none" strokeWidth="3.5" />
    </g>
  ),
  share: (
    <g fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 4v15M10 9.5 16 4l6 5.5" />
      <path d="M8 15H6.5v11.5h19V15H24" />
    </g>
  ),
  back: <path d="M19 6 9 16l10 10M10 16h16" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />,
  next: <path d="M13 6l10 10-10 10M22 16H6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />,
  plus: <path d="M16 6v20M6 16h20" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />,
  check: <path d="m6 16.5 6.5 6.5L26 9" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />,
  star: <path d={STAR_PATH} fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  // A tongue of flame with a hollow core, so it cannot be read as a water drop.
  flame: (
    <path
      fillRule="evenodd"
      d="M17 2c0 6 9 9 9 18a10 10 0 0 1-20 0c0-4.5 2-7.5 4.5-10 0 3 1 5 3 6C13 10 14 5 17 2Zm-1 17c-2.5 2.5-4 4.2-4 6.5a4 4 0 0 0 8 0c0-2.3-1.5-4-4-6.5Z"
      fill="currentColor"
    />
  ),
  clock: (
    <g stroke="currentColor" strokeLinecap="round">
      <circle cx="16" cy="17" r="11" fill="none" strokeWidth="3.5" />
      <path d="M16 11v6l4 3M12.5 3.5h7" fill="none" strokeWidth="3.5" strokeLinejoin="round" />
    </g>
  ),
  bolt: <path d="M18.5 3 7 18h7.5L12.5 29 25 13h-7.5Z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  crown: <path d="m4 11 6 5 6-9 6 9 6-5-2.5 14h-19Z" fill="currentColor" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />,
  together: (
    <g fill="currentColor">
      <circle cx="11" cy="10" r="4.5" />
      <circle cx="22" cy="11.5" r="3.8" />
      <path d="M3 26c0-5 3.5-8.5 8-8.5s8 3.5 8 8.5Z" />
      <path d="M17.5 18.5c1.2-.9 2.8-1.5 4.5-1.5 4 0 7 3 7 7.5v1.5h-8.4c0-3-1.1-5.6-3.1-7.5Z" />
    </g>
  ),
  sad: (
    <g stroke="currentColor" strokeLinecap="round">
      <circle cx="16" cy="16" r="12" fill="none" strokeWidth="3.5" />
      <circle cx="11.5" cy="13" r="1" fill="currentColor" strokeWidth="2.5" />
      <circle cx="20.5" cy="13" r="1" fill="currentColor" strokeWidth="2.5" />
      <path d="M10.5 22c3-3 8-3 11 0" fill="none" strokeWidth="3" />
    </g>
  ),
  // A torn order slip, crossed out: a customer left.
  lost: (
    <g fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <path d="M7 4h18v24l-3-2-3 2-3-2-3 2-3-2-3 2Z" />
      <path d="m12 11 8 8M20 11l-8 8" />
    </g>
  ),
  help: (
    <g fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.5 11a5.5 5.5 0 1 1 8 5c-1.8 1-2.5 2-2.5 4.5" />
      <path d="M16 27h.01" strokeWidth="4.5" />
    </g>
  ),
  // A food truck seen from the side, cab on the right.
  truck: (
    <g fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M3 8h16v14H3ZM19 12h5l4 5v5H19Z" />
      <circle cx="9" cy="24" r="3" stroke="none" />
      <circle cx="23" cy="24" r="3" stroke="none" />
    </g>
  ),
  chevron: <path d="m12 6 10 10-10 10" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />,
  // Order receipt.
  receipt: (
    <g fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <path d="M7 4h18v24l-3-2-3 2-3-2-3 2-3-2-3 2Z" />
      <path d="M12 11h8M12 17h8" />
    </g>
  ),
  // Service bell.
  bell: (
    <g fill="currentColor">
      <path d="M5 23c0-7 4.5-12 11-12s11 5 11 12Z" />
      <rect x="3" y="25" width="26" height="4" rx="2" />
      <rect x="14.5" y="6" width="3" height="5" />
      <rect x="11.5" y="4" width="9" height="3.5" rx="1.75" />
    </g>
  ),
  knife: <path d="M4 22 22 4c4 4 5 10 1 15l-5 4Zm12 1 4-4 8 8a2.8 2.8 0 0 1-4 4Z" fill="currentColor" />,
  hourglass: (
    <g fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <path d="M8 4h16M8 28h16M10 4c0 7 6 8 6 12s-6 5-6 12M22 4c0 7-6 8-6 12s6 5 6 12" />
      <path d="M12.5 27c.5-3 3.5-4 3.5-4s3 1 3.5 4Z" fill="currentColor" />
    </g>
  ),
  // Pointing hand for the tap demonstration: stucco with a navy edge, whatever it sits on.
  hand: (
    <path
      d="M12 4.5a2.5 2.5 0 0 1 5 0V14l1-.2c.3-2.6 4.5-2.4 4.6.2l.9.2c.6-2 4.5-1.8 4.5 1v5.3c0 5.5-3.6 9.500-9 9.500h-2.5c-3 0-4.6-1.2-6.2-3.6l-4.9-7.4c-1.6-2.6 1.8-5.1 3.9-2.7L12 19Z"
      fill="#f6f1e6"
      stroke="#1d2b4f"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
  ),
  // Chef shapes: the second signal beside chef colour in the lobby.
  // A puffy toque over a band: opens the wardrobe (chef skins).
  chefHat: (
    <g fill="currentColor">
      <circle cx="10.5" cy="13" r="5.5" />
      <circle cx="21.5" cy="13" r="5.5" />
      <circle cx="16" cy="9.5" r="6.5" />
      <rect x="8" y="13" width="16" height="6" />
      <rect x="9" y="21" width="14" height="7" rx="2.5" />
    </g>
  ),
  install: <path d="M16 4v15M9.5 13l6.5 6.5 6.5-6.5M6 24.5h20" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />,
  close: <path d="M8 8l16 16M24 8 8 24" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />,
  chefCircle: <circle cx="16" cy="16" r="11" fill="currentColor" />,
  chefSquare: <rect x="6" y="6" width="20" height="20" rx="2" fill="currentColor" />,
  chefTriangle: <path d="M16 4 29 27H3Z" fill="currentColor" />,
  chefDiamond: <path d="M16 2 30 16 16 30 2 16Z" fill="currentColor" />,
  sparkle: (
    <path
      d="M16 3c.9 6.4 3.6 9.1 10 10-6.4.9-9.1 3.6-10 10-.9-6.4-3.6-9.1-10-10 6.4-.9 9.1-3.6 10-10ZM25 20c.4 2.6 1.4 3.6 4 4-2.6.4-3.6 1.4-4 4-.4-2.6-1.4-3.6-4-4 2.6-.4 3.6-1.4 4-4Z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  ),
  alert: (
    <g fill="currentColor">
      <rect x="13" y="4" width="6" height="16" rx="3" />
      <circle cx="16" cy="25.5" r="3.2" />
    </g>
  ),
  // Settings and info glyphs (appended; see the Settings, How to play and legal screens).
  // A cog: a ring, plus eight teeth made from a dashed circle.
  gear: (
    <g fill="none" stroke="currentColor">
      <circle cx="16" cy="16" r="8" strokeWidth="4.5" />
      <circle cx="16" cy="16" r="12.2" strokeWidth="5" strokeDasharray="4.8 5.5" />
    </g>
  ),
  music: (
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 23V7l14-3v16" fill="none" strokeWidth="3.5" />
      <ellipse cx="8.5" cy="23.5" rx="4.5" ry="3.5" fill="currentColor" strokeWidth="1" />
      <ellipse cx="22.5" cy="20.5" rx="4.5" ry="3.5" fill="currentColor" strokeWidth="1" />
    </g>
  ),
  vibrate: (
    <g fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <rect x="10.5" y="4.5" width="11" height="23" rx="3" />
      <path d="M5.5 11v10M26.5 11v10M1.8 14v4M30.2 14v4" />
    </g>
  ),
  // A ball leaving speed lines behind it: reduce motion.
  motion: (
    <g stroke="currentColor" strokeLinecap="round">
      <circle cx="21.5" cy="16" r="6.5" fill="currentColor" strokeWidth="1" />
      <path d="M3.5 10.5h9M1.5 16h9M3.5 21.5h9" fill="none" strokeWidth="3.2" />
    </g>
  ),
  graphics: (
    <g fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="5.5" width="25" height="21" rx="3.5" />
      <path d="m6 23 6.5-7.5 5 5.500 3-3 5.500 5" />
      <circle cx="22" cy="12" r="2" fill="currentColor" />
    </g>
  ),
  trash: (
    <g fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 8.5h22M12 8.5V5h8v3.500M8 8.5l1.300 18.500h13.400L24 8.500M13.500 13.500v8M18.500 13.500v8" />
    </g>
  ),
  // A page with a folded corner and text lines: terms.
  doc: (
    <g fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7.5 3.500h11l6 6V28.500h-17Z" />
      <path d="M18 4v6h6M11.500 16.500h9M11.500 21.500h9" />
    </g>
  ),
  lock: (
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <rect x="6.500" y="14" width="19" height="14" rx="3" fill="currentColor" strokeWidth="1.500" />
      <path d="M10.500 14v-3.500a5.500 5.500 0 0 1 11 0V14" fill="none" strokeWidth="3.500" />
    </g>
  ),
  // An open book: the full how-to-play guide.
  book: (
    <g fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 8.500C12.500 6 8 5.500 4 6v18c4-.5 8.500 0 12 2.500 3.500-2.500 8-3 12-2.500V6c-4-.5-8.500 0-12 2.500ZM16 8.500v18" />
    </g>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof GLYPHS;

/**
 * One interface glyph. Decorative by default (hidden from screen readers), because the control
 * around it carries the accessible name.
 * @param props.name - which glyph
 * @param props.className - size and colour classes (defaults to 1em square)
 * @param props.label - give the icon its own accessible name when it stands alone
 */
export function Icon({ name, className = 'size-[1em]', label }: { name: IconName; className?: string; label?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {GLYPHS[name]}
    </svg>
  );
}
