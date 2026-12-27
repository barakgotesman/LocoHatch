import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { TONE_VARS } from '../../components';
import type { Tone } from '../../components';

/** Glyphs the shared icon set does not have: a camera, a tray with an arrow, two sheets, a frame. */
export type PostcardGlyphName = 'camera' | 'download' | 'copy' | 'frame';

const GLYPHS: Record<PostcardGlyphName, ReactNode> = {
  camera: (
    <>
      <path d="M4 10h5l2-3h10l2 3h5v16H4z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="16" cy="17.5" r="5" fill="none" stroke="var(--face, #f6f1e6)" strokeWidth="3" />
    </>
  ),
  download: <path d="M16 5v14m-7-6 7 7 7-7M6 26h20" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />,
  copy: (
    <>
      <rect x="11" y="11" width="16" height="16" rx="3" fill="none" stroke="currentColor" strokeWidth="3.5" />
      <path d="M21 7H8a2 2 0 0 0-2 2v14" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
  frame: (
    <>
      <rect x="5" y="5" width="22" height="22" rx="2" fill="none" stroke="currentColor" strokeWidth="3.5" />
      <rect x="11" y="11" width="10" height="10" fill="currentColor" />
    </>
  ),
};

/**
 * One postcard glyph, decorative (the button around it carries the accessible name).
 * @param props.name - which glyph
 * @param props.className - size and colour classes
 */
export function PostcardGlyph({ name, className = 'size-6' }: { name: PostcardGlyphName; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden>
      {GLYPHS[name]}
    </svg>
  );
}

/**
 * A round porthole button carrying a postcard glyph, same look as the game's IconButton.
 * @param props.glyph - the glyph
 * @param props.tone - colour role
 * @param props.diameter - px, at least 48
 * @param props.aria-label - required accessible name
 */
export function GlyphButton({
  glyph,
  tone = 'secondary',
  diameter = 56,
  className = '',
  style,
  ...rest
}: { glyph: PostcardGlyphName; tone?: Tone; diameter?: number; 'aria-label': string } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>) {
  return (
    <button
      type="button"
      className={`press porthole grid shrink-0 select-none place-items-center ${className}`}
      style={{ ...TONE_VARS[tone], width: diameter, height: diameter, ...style }}
      {...rest}
    >
      <PostcardGlyph name={glyph} className="size-[46%]" />
    </button>
  );
}
