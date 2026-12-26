import { useRef } from 'react';
import { useMotion } from '../../components';

const NAVY = '#1d2b4f';
const STUCCO = '#f6f1e6';
const CORAL = '#f26b3a';
const SEA = '#14708f';
const TURQUOISE = '#2bb7c4';
const SAND = '#ebd3a0';
const STONE = '#d9b177';
const STONE_DARK = '#b98a52';
const PALM = '#3f7a45';

/** One wavy line across the poster, long enough to drift by a full wavelength without a gap. */
function wave(y: number): string {
  return `M-40 ${y}q10 -7 20 0${' t20 0'.repeat(23)}`;
}

/**
 * A Bauhaus balcony: a white slab with one rounded end and the shadow line under it.
 * @param props.y - top edge
 */
function Balcony({ y }: { y: number }) {
  return (
    <>
      <path d={`M276 ${y + 11}H400v5H290q-10 0-14-5Z`} fill={NAVY} opacity="0.18" />
      <path d={`M283 ${y}H400v12H283a6 6 0 0 1 0-12Z`} fill="#fff" />
    </>
  );
}

/**
 * The title poster: a sunset over Tel Aviv drawn in flat print colours. Jaffa's clock tower on the
 * left, a White City block on the right, a lifeguard hut, the sea, and the truck open for business
 * on the promenade. Sea lines drift and the truck idles (both off under reduced motion).
 * @param props.className - placement classes; the art is anchored to the bottom and cropped to fit
 */
export function PosterArt({ className = '' }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useMotion(
    ref,
    (gsap) => {
      gsap.to('[data-wave]', { x: (i: number) => (i % 2 ? -40 : 40), duration: 5, ease: 'none', repeat: -1 });
      gsap.to('[data-truck]', { y: -2.5, duration: 0.7, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    },
    [],
    { late: true },
  );
  return (
    <svg ref={ref} viewBox="0 0 400 590" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      {/* Sunset sky bands and the sun, sliced by thin lines the way screen prints were. */}
      <path d="M0 180h400v130H0Z" fill="#fbdcae" />
      <path d="M0 232h400v78H0Z" fill="#ffc08a" />
      <circle cx="206" cy="212" r="104" fill={CORAL} />
      <path d="M80 238h252v3H80ZM80 252h252v6H80ZM80 270h252v9H80Z" fill="#ffc08a" />

      {/* Jaffa: stone hill, houses and the square clock tower. */}
      <path d="M0 236c30 0 48 8 70 26s36 34 62 48H0Z" fill={STONE} />
      <path d="M6 240h30v34H6ZM40 252h24v28H40ZM70 270h22v24H70Z" fill="#e8c795" />
      <path d="M13 250h6v10h-6ZM25 250h6v10h-6ZM48 262h7v10h-7ZM77 278h7v9h-7Z" fill={STONE_DARK} />
      <path d="M40 252a12 9 0 0 1 24 0Z" fill={STONE_DARK} />
      <path d="M92 190h30v102H92ZM88 186h38v7H88ZM95 168h24v18H95Z" fill="#e8c795" />
      <path d="M110 193h12v99h-12Z" fill={STONE} />
      <path d="M95 168a12 13 0 0 1 24 0Z" fill={SEA} />
      <path d="M106 146h2v12h-2Z" fill={NAVY} />
      <circle cx="107" cy="207" r="9" fill={STUCCO} stroke={NAVY} strokeWidth="2.5" />
      <path d="M107 202v5l4 2" fill="none" stroke={NAVY} strokeWidth="2" strokeLinecap="round" />
      <path d="M102 290v-18a5 7 0 0 1 10 0v18Z" fill={STONE_DARK} />

      {/* White City block: horizontal balconies wrapping one rounded corner. */}
      <path d="M288 146h112v164H304a16 16 0 0 1-16-16V162a16 16 0 0 1 16-16ZM322 132h60v14h-60Z" fill={STUCCO} />
      {[164, 198, 232, 266].map((y) => (
        <rect key={y} x="300" y={y} width="112" height="12" rx="6" fill={NAVY} opacity="0.82" />
      ))}
      {[176, 210, 244, 278].map((y) => (
        <Balcony key={y} y={y} />
      ))}

      {/* The sea, with drifting foam lines. */}
      <path d="M0 292h400v50H0Z" fill={TURQUOISE} />
      <path d="M0 326h400v70H0Z" fill={SEA} />
      <g fill="none" stroke={STUCCO} strokeWidth="2.5" strokeLinecap="round">
        <path data-wave d={wave(309)} opacity="0.8" />
        <path data-wave d={wave(342)} opacity="0.6" />
        <path data-wave d={wave(366)} opacity="0.4" />
      </g>

      {/* Lifeguard hut on stilts. */}
      <path d="M30 352 22 398M62 352l8 46M34 370h24" stroke={STUCCO} strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M20 320h52v34H20Z" fill={STUCCO} />
      <path d="M14 322c8-18 56-18 64 0Z" fill={CORAL} />
      <path d="M28 330h36v12H28Z" fill={NAVY} />
      <path d="M46 303v-15l16 5-16 5" fill="#c4302a" stroke={NAVY} strokeWidth="1.5" />

      {/* Promenade and beach: the wave mosaic, then sand down to the thumb zone. */}
      <path d="M0 386h400v204H0Z" fill={SAND} />
      <path d="M0 386h400v26H0Z" fill={STUCCO} />
      <g fill="none" stroke={NAVY} strokeWidth="4" opacity="0.85">
        <path d={wave(395)} />
        <path d={wave(405)} />
      </g>

      {/* Beach umbrella. */}
      <path d="M362 356v60" stroke={NAVY} strokeWidth="4" />
      <path d="M322 362a40 30 0 0 1 80 0Z" fill="#c4302a" />
      <path d="M348 362c2-20 8-30 14-30s12 10 14 30Z" fill={STUCCO} />

      {/* The truck: an orange van with a striped awning over a lit hatch. */}
      <ellipse cx="204" cy="420" rx="120" ry="7" fill={NAVY} opacity="0.22" />
      <g data-truck>
        <path d="M94 318a12 12 0 0 1 12-12h158c30 0 56 26 56 62v30a8 8 0 0 1-8 8H94Z" fill={CORAL} />
        <path d="M94 388h226v10a8 8 0 0 1-8 8H94Z" fill={NAVY} />
        <path d="M94 376h226v6H94Z" fill={STUCCO} />
        <path d="M268 320c18 2 34 18 37 40h-37Z" fill="#cdeff2" />
        <path d="M112 326h136v46H112Z" fill={NAVY} />
        <path d="M118 332h124v40H118Z" fill="#ffd98a" />
        {/* The chef at the hatch, in silhouette. */}
        <path d="M153 372c0-18 30-18 30 0Z" fill={NAVY} />
        <circle cx="168" cy="353" r="9" fill={NAVY} />
        <path d="M158 345c-4-10 24-10 20 0Z" fill="#fff" />
        <path d="M206 364h24v8h-24Z" fill={PALM} />
        <path d="M108 370h144v7H108Z" fill={STUCCO} />
        {Array.from({ length: 8 }, (_, i) => (
          <path key={i} d={`M${112 + i * 17} 314h17v18a8.5 8.5 0 0 1-17 0Z`} fill={i % 2 ? STUCCO : TURQUOISE} />
        ))}
      </g>
      {[134, 276].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="405" r="19" fill={NAVY} />
          <circle cx={cx} cy="405" r="8" fill={STUCCO} />
        </g>
      ))}
    </svg>
  );
}
