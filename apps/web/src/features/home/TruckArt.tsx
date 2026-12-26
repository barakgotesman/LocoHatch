const INK = '#1b1433';

/**
 * The title screen's truck, drawn flat in the scene's paint (teal body, trim yellow, pink awning)
 * with the UI's ink outline. Its serving hatch is left open and lit: the Play button sits in it,
 * so "start" literally means opening the hatch.
 * @param props.className - sizing classes
 */
export function TruckArt({ className = '' }: { className?: string }) {
  // Awning scallops: alternating pink and paper stripes, each ending in a half-round tab.
  const stripes = Array.from({ length: 8 }, (_, i) => i);
  return (
    <svg viewBox="0 0 340 230" className={className} aria-hidden>
      {/* Ground shadow, tinted not black (art brief: shadows are purple). */}
      <ellipse cx="170" cy="214" rx="150" ry="10" fill="#0a0816" />

      {/* Body */}
      <rect x="18" y="34" width="304" height="160" rx="26" fill="#1f8a91" stroke={INK} strokeWidth="6" />
      {/* Cab nose on the right */}
      <path d="M262 34h22c20 0 38 18 38 40v94a26 26 0 0 1-26 26h-34Z" fill="#26a1a9" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
      <rect x="276" y="56" width="32" height="44" rx="10" fill="#bfe9f2" stroke={INK} strokeWidth="5" />
      {/* Trim band */}
      <rect x="21" y="150" width="298" height="16" fill="#ffc857" stroke={INK} strokeWidth="5" />
      {/* Roof rack */}
      <rect x="44" y="20" width="200" height="16" rx="8" fill="#ffc857" stroke={INK} strokeWidth="5" />

      {/* Hatch opening, lit warm from inside */}
      <rect x="44" y="56" width="210" height="88" rx="14" fill="#ffe7a8" stroke={INK} strokeWidth="6" />
      <rect x="52" y="108" width="194" height="28" rx="6" fill="#ffd477" />
      {/* Counter ledge */}
      <rect x="34" y="138" width="230" height="14" rx="6" fill="#e6e1f2" stroke={INK} strokeWidth="5" />

      {/* Awning over the hatch */}
      <g stroke={INK} strokeWidth="5" strokeLinejoin="round">
        <path d="M34 44h230l10 26H24Z" fill="#ff4f81" />
        {stripes.map((i) => {
          const w = 250 / 8;
          const x = 24 + i * w;
          return (
            <path
              key={i}
              d={`M${x} 70h${w}v4a${w / 2} ${w / 2} 0 0 1-${w} 0Z`}
              fill={i % 2 === 0 ? '#ff4f81' : '#fff8ea'}
            />
          );
        })}
      </g>

      {/* Wheels */}
      {[86, 250].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="194" r="24" fill="#2b2547" stroke={INK} strokeWidth="6" />
          <circle cx={cx} cy="194" r="9" fill="#ffc857" stroke={INK} strokeWidth="4" />
        </g>
      ))}
    </svg>
  );
}
