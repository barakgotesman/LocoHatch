/** A door with an arrow leaving it: the "leave the party" glyph (the shared icon set has none). */
export function LeaveGlyph({ className = 'size-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M13 5H6v22h7M13 16h14M22 10l6 6-6 6" />
    </svg>
  );
}

/** A plain cross: the "close the party" glyph. */
export function CloseGlyph({ className = 'size-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" aria-hidden>
      <path d="M8 8l16 16M24 8 8 24" />
    </svg>
  );
}
