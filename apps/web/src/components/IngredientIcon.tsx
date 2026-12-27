import type { ReactNode } from 'react';

/** One thin navy edge keeps each shape readable on stucco and navy alike. */
const INK = '#1d2b4f';
const S = { stroke: INK, strokeWidth: 1.6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

/**
 * Ingredient art for order tickets. Each one has a distinct silhouette (dome, slab, wavy leaf,
 * round slice, wedge, carton) so recipes read by outline alone, as the spec requires. Drawn on a
 * 32 x 32 grid in the scene's food colours with a thin navy edge.
 */
const ART: Record<string, ReactNode> = {
  bun: (
    <g {...S}>
      <path d="M4 20c0-7.5 5.4-13 12-13s12 5.5 12 13Z" fill="#f5a742" />
      <rect x="4" y="20" width="24" height="5.5" rx="2.5" fill="#f9cf7d" />
      <g fill="#fff8ea" stroke="none">
        <ellipse cx="11" cy="13.5" rx="1.4" ry="0.9" transform="rotate(-25 11 13.5)" />
        <ellipse cx="16.5" cy="11" rx="1.4" ry="0.9" />
        <ellipse cx="21" cy="14.5" rx="1.4" ry="0.9" transform="rotate(25 21 14.5)" />
        <ellipse cx="15" cy="16" rx="1.4" ry="0.9" />
      </g>
    </g>
  ),
  patty: (
    <g {...S}>
      <rect x="3.5" y="10" width="25" height="12" rx="6" fill="#8b4a2b" />
      <path d="M9 13.5l3 5M15 13.5l3 5M21 13.5l3 5" stroke="#4e2414" strokeWidth="2" />
    </g>
  ),
  lettuce: (
    <g {...S}>
      <path
        d="M4 18c1-6 5-10 12-10s11 4 12 10c-1.6 1.6-3 1.6-4.2.4-1.4 1.6-3 1.6-4.4 0-1.4 1.6-3 1.6-4.4 0-1.4 1.6-3 1.6-4.4 0-1.6 1.6-3.2 1.6-4.6-.4Z"
        fill="#69d35b"
      />
      <path d="M16 9.5v8M16 13l-4 3M16 13l4 3" stroke="#2f8f3a" strokeWidth="1.8" fill="none" />
    </g>
  ),
  tomato: (
    <g {...S}>
      <circle cx="16" cy="16.5" r="11" fill="#ff5346" />
      <circle cx="16" cy="16.5" r="7" fill="#ff8a72" stroke="#c22a24" strokeWidth="1.6" />
      <path d="M16 9.5v14M9.5 16.5h13" stroke="#c22a24" strokeWidth="1.6" />
      <g fill="#fff3c4" stroke="none">
        <circle cx="12.6" cy="13.2" r="1.1" />
        <circle cx="19.4" cy="13.2" r="1.1" />
        <circle cx="12.6" cy="19.8" r="1.1" />
        <circle cx="19.4" cy="19.8" r="1.1" />
      </g>
    </g>
  ),
  cheese: (
    <g {...S}>
      <path d="M3.5 22.5 25 8.5l3.5 5v9Z" fill="#ffd23f" />
      <path d="M3.5 22.5h25v3.5h-25Z" fill="#f0b020" />
      <g fill="#e09a12" stroke="none">
        <circle cx="19" cy="17.5" r="2" />
        <circle cx="24.5" cy="15" r="1.3" />
        <circle cx="12.5" cy="20" r="1.3" />
      </g>
    </g>
  ),
  fries: (
    <g {...S}>
      <g fill="#ffd54a">
        <rect x="8" y="4" width="3.6" height="14" rx="1.2" transform="rotate(-10 9.8 11)" />
        <rect x="12.3" y="2.5" width="3.6" height="15" rx="1.2" />
        <rect x="16.6" y="3" width="3.6" height="15" rx="1.2" transform="rotate(6 18.4 10.5)" />
        <rect x="20.6" y="5" width="3.6" height="13" rx="1.2" transform="rotate(14 22.4 11.5)" />
      </g>
      <path d="M6.5 13h19l-2.5 15h-14Z" fill="#c4302a" />
      <path d="M13.5 18.5c1.4 1.4 3.6 1.4 5 0" stroke="#fff8ea" strokeWidth="2" fill="none" />
    </g>
  ),
  // Tutorial tokens: an empty plate, a finished dish and ruined food.
  plate: (
    <g {...S}>
      <ellipse cx="16" cy="18" rx="13.5" ry="8.5" fill="#fff" />
      <ellipse cx="16" cy="17" rx="7.5" ry="4.2" fill="#e4dac4" />
    </g>
  ),
  dish: (
    <g {...S}>
      <ellipse cx="16" cy="24" rx="13.5" ry="5" fill="#fff" />
      <path d="M7 15c0-5.5 4-9 9-9s9 3.5 9 9Z" fill="#f5a742" />
      <path d="M6 15h20l-2.5 3-3-1.5-4 2-4-2-3 1.5Z" fill="#69d35b" />
      <rect x="7" y="18" width="18" height="6" rx="3" fill="#8b4a2b" />
    </g>
  ),
  burnt: (
    <g {...S}>
      <path d="M4 25c0-6 4-10 8-9 1-4 7-4 8 0 4-1 8 3 8 9-6 3-18 3-24 0Z" fill="#3a3432" />
      <path d="M10 11c-2-2 2-4 0-7M16 9c-2-2 2-4 0-7M22 11c-2-2 2-4 0-7" fill="none" stroke="#7b7470" strokeWidth="2.2" />
    </g>
  ),
};


/**
 * A tall milkshake: a tapered cup, a swirl of cream with a cherry on top and a straw. The colour
 * is the flavour; the shared silhouette says "shake".
 * @param fill - shake colour
 * @returns the icon art
 */
function shake(fill: string): ReactNode {
  return (
    <g {...S}>
      <path d="M17.5 2.5 19 8" fill="none" stroke="#e8432e" strokeWidth="2.4" />
      <path d="M8 11.5c0-4 3-6 8-6s8 2 8 6Z" fill="#fff8ea" />
      <path d="M6.5 11.5h19l-2.2 16.5a1.5 1.5 0 0 1-1.5 1.3H10.2a1.5 1.5 0 0 1-1.5-1.3Z" fill={fill} />
      <path d="M8 16.5h16" stroke="#fff8ea" strokeWidth="2" fill="none" />
      <circle cx="16" cy="5.2" r="2" fill="#e8432e" />
    </g>
  );
}

/** Ingredients added with the multi-step recipes: prep veg, steak, sauce, drinks and shakes. */
const MORE_ART: Record<string, ReactNode> = {
  onion: (
    <g {...S}>
      <path d="M16 3.5c.8 2.6 1.4 4 1.6 5.2 5 1.4 8.4 5.6 8.4 10.3 0 5.4-4.3 8.5-10 8.5S6 24.4 6 19c0-4.7 3.4-8.9 8.4-10.3.2-1.2.8-2.6 1.6-5.2Z" fill="#d9a4e8" />
      <path d="M16 9v18.5M11.5 11c-3 4-3 12 1 16.5M20.5 11c3 4 3 12-1 16.5" fill="none" stroke="#8d4fa8" strokeWidth="1.5" />
    </g>
  ),
  steak: (
    <g {...S}>
      <path d="M4 14c0-5 5-8 11-8 7 0 13 3 13 9 0 6-5 11-12 11-7 0-12-5-12-12Z" fill="#c4473a" />
      <path d="M6.5 13.5c1.5-4 5-5.5 9-5.5 5.5 0 10 2 10.5 6" fill="none" stroke="#fbe3d4" strokeWidth="2.4" />
      <circle cx="19.5" cy="17.5" r="3.4" fill="#fff8ea" />
      <path d="M9 18c2 2.5 4.5 3.5 7 3.5" fill="none" stroke="#7a2a22" strokeWidth="1.8" />
    </g>
  ),
  toastedBun: (
    <g {...S}>
      <path d="M4 20c0-7.5 5.4-13 12-13s12 5.5 12 13Z" fill="#c7791e" />
      <rect x="4" y="20" width="24" height="5.5" rx="2.5" fill="#e9b25d" />
      <path d="M9 18.5c2.5-3.5 5.5-5 7-5M15 11.5c3 0 5.5 1.2 7.5 3.5" fill="none" stroke="#7a4310" strokeWidth="2" />
    </g>
  ),
  sauce: (
    <g {...S}>
      <path d="M12 12h8l2 3v12a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V15Z" fill="#e8432e" />
      <path d="M14.5 12V7.5h3V12" fill="#fff8ea" />
      <path d="M15 7.5c0-2 2-3 3.5-1" fill="none" />
      <rect x="11.5" y="17.5" width="9" height="5.5" rx="2" fill="#fff8ea" stroke="none" />
    </g>
  ),
  cup: (
    <g {...S}>
      <path d="M6.5 7h19l-2.4 20.4a1.6 1.6 0 0 1-1.6 1.4h-11a1.6 1.6 0 0 1-1.6-1.4Z" fill="#fff8ea" />
      <path d="M7.4 13.5h17.2l-.6 5.5H8Z" fill="#5fb4e8" stroke="none" />
    </g>
  ),
  lemon: (
    <g {...S}>
      <path d="M3.5 17c0-5.5 5.5-9 12.5-9s12.5 3.5 12.5 9-5.5 8-12.5 8S3.5 22.5 3.5 17Z" fill="#ffe14d" />
      <path d="M5.5 11.5c2-.5 3.5.5 4 2M26.5 22.5c-2 .5-3.5-.5-4-2" fill="none" stroke="#e0b81a" strokeWidth="2" />
      <path d="M20 8c1-3 3-4 6-3.5-.5 3-2.5 4.5-5 4.5Z" fill="#69d35b" />
    </g>
  ),
  lemonade: (
    <g {...S}>
      <path d="M20 3 17.5 10" fill="none" stroke="#e8432e" strokeWidth="2.4" />
      <path d="M6.5 9h19l-2.2 18.4a1.6 1.6 0 0 1-1.6 1.4H10.3a1.6 1.6 0 0 1-1.6-1.4Z" fill="#fff8ea" />
      <path d="M7.4 13h17.2l-1.3 12.5H8.7Z" fill="#ffe14d" stroke="none" />
      <circle cx="23.5" cy="9" r="4.4" fill="#ffe14d" />
      <path d="M23.5 5v8M19.5 9h8" stroke="#e0b81a" strokeWidth="1.3" />
    </g>
  ),
  iceCream: (
    <g {...S}>
      <path d="M9.5 15 16 29.5 22.5 15Z" fill="#e9b25d" />
      <path d="M12 18.5l4 7.5M16 16.5l3 6.5M20 18.5l-2.5 4.5" fill="none" stroke="#a8742a" strokeWidth="1.3" />
      <circle cx="16" cy="11.5" r="7.5" fill="#fff0f5" />
      <circle cx="16" cy="4.8" r="2" fill="#e8432e" />
    </g>
  ),
  strawberry: (
    <g {...S}>
      <path d="M16 28c-7-4-11-10-11-15 0-3.5 3-5.5 6-5.5 2 0 3.5.8 5 .8s3-.8 5-.8c3 0 6 2 6 5.5 0 5-4 11-11 15Z" fill="#ff4d5e" />
      <path d="M10 8c2-3 4-3.5 6-1.5 2-2 4-1.5 6 1.5-2 1-4 .8-6-.5-2 1.3-4 1.5-6 .5Z" fill="#69d35b" />
      <g fill="#fff3c4" stroke="none">
        <circle cx="11" cy="14" r="1" />
        <circle cx="16" cy="13" r="1" />
        <circle cx="21" cy="14" r="1" />
        <circle cx="13.5" cy="19" r="1" />
        <circle cx="18.5" cy="19" r="1" />
        <circle cx="16" cy="23.5" r="1" />
      </g>
    </g>
  ),
  chocolate: (
    <g {...S}>
      <rect x="5" y="5" width="22" height="22" rx="3" fill="#7a4a2b" />
      <path d="M5 12.3h22M5 19.7h22M12.3 5v22M19.7 5v22" stroke="#4e2c16" strokeWidth="1.5" />
      <path d="M7 7.5h3" stroke="#b0805a" strokeWidth="1.6" />
    </g>
  ),
  strawberryShake: shake('#ff8aa3'),
  chocolateShake: shake('#8b5a3b'),
};

/** Shown for an ingredient with no art yet, so a content addition never renders blank. */
const UNKNOWN = (
  <g {...S}>
    <circle cx="16" cy="16" r="11" fill="#d9d2ea" />
    <path d="M12.5 13a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.2-1.5 2.3" fill="none" strokeWidth="2.6" />
    <circle cx="16" cy="22.5" r="0.6" fill={INK} strokeWidth="2.4" />
  </g>
);

/**
 * One ingredient (or tutorial token) drawn as a flat icon.
 * @param props.id - ingredient id from content (bun, patty, ...)
 * @param props.className - size classes
 * @param props.label - accessible name; omit when a parent already names the recipe
 */
export function IngredientIcon({ id, className = 'size-7', label }: { id: string; className?: string; label?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {ART[id] ?? MORE_ART[id] ?? UNKNOWN}
    </svg>
  );
}
