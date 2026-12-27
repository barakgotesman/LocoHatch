import type { ReactNode } from 'react';

/** One loop of the chopping animation, in seconds. Three chops land at 10%, 43% and 77% of it. */
const LOOP_SEC = 3.6;

/**
 * Every rule for the loader. Each moving part is its own svg layer, and only `transform` and
 * `opacity` are animated on it, so the browser runs the motion on the compositor. That keeps it
 * smooth while the main thread is busy loading and compiling the 3D scene (animating shapes
 * inside one svg runs on the main thread and freezes exactly then). All offsets are percentages
 * of the 180 x 140 layer, so 12 units across is 6.667% and 34 units down is 24.29%.
 *
 * Motion lives behind `no-preference`, so with reduced motion the base styles are the picture:
 * a half-chopped tomato, three slices and the knife raised.
 */
const CSS = `
.chop-layer { position: absolute; inset: 0; width: 100%; height: 100%; }
.chop-tomato { transform-origin: 16.67% 52.86%; transform: scaleX(0.55); }
.chop-knife { transform: translateY(-24.29%); }
.chop-slice { transform-origin: 60% 74.3%; }
.chop-slice-2 { transform-origin: 67.8% 74.3%; }
.chop-slice-3 { transform-origin: 75.6% 74.3%; }
@media (prefers-reduced-motion: no-preference) {
  .chop-tomato, .chop-knife, .chop-slice { will-change: transform, opacity; }
  .chop-tomato { animation: chop-tomato ${LOOP_SEC}s linear infinite; }
  .chop-knife { animation: chop-knife ${LOOP_SEC}s ease-in-out infinite; }
  .chop-slice-1 { animation: chop-slice-1 ${LOOP_SEC}s linear infinite; }
  .chop-slice-2 { animation: chop-slice-2 ${LOOP_SEC}s linear infinite; }
  .chop-slice-3 { animation: chop-slice-3 ${LOOP_SEC}s linear infinite; }
}
/* The tomato loses a slice width at each chop (its right edge moves from 94 to 82, 70, 58) and is whole again at the loop's end. */
@keyframes chop-tomato {
  0%, 9.9% { transform: scaleX(1); opacity: 1; }
  10%, 42.9% { transform: scaleX(0.8125); }
  43%, 76.9% { transform: scaleX(0.625); }
  77%, 95% { transform: scaleX(0.4375); opacity: 1; }
  98% { transform: scaleX(0.4375); opacity: 0; }
  98.1% { transform: scaleX(1); opacity: 0; }
  100% { transform: scaleX(1); opacity: 1; }
}
/* Down at each chop, up and one slice width along between chops. */
@keyframes chop-knife {
  0% { transform: translate(0, -24.29%); }
  10% { transform: translate(0, 0); }
  20% { transform: translate(0, -24.29%); }
  30% { transform: translate(-6.667%, -24.29%); }
  43% { transform: translate(-6.667%, 0); }
  53% { transform: translate(-6.667%, -24.29%); }
  65% { transform: translate(-13.333%, -24.29%); }
  77% { transform: translate(-13.333%, 0); }
  87% { transform: translate(-13.333%, -24.29%); }
  100% { transform: translate(0, -24.29%); }
}
@keyframes chop-slice-1 {
  0%, 9.9% { opacity: 0; transform: translate(-5.56%, -8.57%) scale(0.6); }
  15% { opacity: 1; transform: translate(0, 0) scale(1); }
  94% { opacity: 1; }
  98%, 100% { opacity: 0; }
}
@keyframes chop-slice-2 {
  0%, 42.9% { opacity: 0; transform: translate(-12.2%, -8.57%) scale(0.6); }
  48% { opacity: 1; transform: translate(0, 0) scale(1); }
  94% { opacity: 1; }
  98%, 100% { opacity: 0; }
}
@keyframes chop-slice-3 {
  0%, 76.9% { opacity: 0; transform: translate(-18.9%, -8.57%) scale(0.6); }
  82% { opacity: 1; transform: translate(0, 0) scale(1); }
  94% { opacity: 1; }
  98%, 100% { opacity: 0; }
}`;

/** Where the three slices come to rest on the board (x of their centre). */
const SLICE_X = [108, 122, 136] as const;

/**
 * One full-size layer of the picture: an svg over the whole 180 x 140 scene, so every part keeps
 * the same coordinates and can still be moved as a single compositor layer.
 * @param props.className - layer classes (the animated ones)
 * @param props.children - the part's shapes
 */
function Layer({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 180 140" className={`chop-layer ${className}`} aria-hidden>
      {children}
    </svg>
  );
}

/**
 * A wordless loading animation: a cleaver chops a tomato into slices on a wooden board, over and
 * over. Flat SVG layers with gradients for volume, so it draws on the very first frame, before
 * three.js has loaded, and keeps moving while the scene loads. Decorative: the screen that owns
 * it announces the loading state.
 * @param props.className - sizing classes for the box (width only; the height follows)
 */
export function ChopLoader({ className = '' }: { className?: string }) {
  return (
    <div className={`relative ${className}`} style={{ aspectRatio: '180 / 140' }} aria-hidden>
      <style>{CSS}</style>

      {/* Board with a soft shadow under it. */}
      <Layer>
        <defs>
          <linearGradient id="chop-board" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e9b877" />
            <stop offset="1" stopColor="#b9813f" />
          </linearGradient>
        </defs>
        <ellipse cx="90" cy="124" rx="78" ry="6" fill="#1d2b4f" opacity="0.18" />
        <rect x="12" y="104" width="156" height="16" rx="6" fill="url(#chop-board)" />
        <rect x="12" y="104" width="156" height="4" rx="2" fill="#fff" opacity="0.28" />
      </Layer>

      {SLICE_X.map((x, i) => (
        <Layer key={x} className={`chop-slice chop-slice-${i + 1}`}>
          <defs>
            <radialGradient id={`chop-slice-grad-${i}`} cx="40%" cy="30%" r="80%">
              <stop offset="0" stopColor="#ff9c82" />
              <stop offset="0.6" stopColor="#ee5a3e" />
              <stop offset="1" stopColor="#b8301f" />
            </radialGradient>
          </defs>
          <ellipse cx={x} cy="75" rx="5.5" ry="29" fill={`url(#chop-slice-grad-${i})`} />
          <ellipse cx={x + 0.5} cy="76" rx="2.6" ry="21" fill="#ffb09a" opacity="0.55" />
        </Layer>
      ))}

      <Layer className="chop-tomato">
        <defs>
          <radialGradient id="chop-tomato-grad" cx="38%" cy="32%" r="75%">
            <stop offset="0" stopColor="#ff8a6e" />
            <stop offset="0.55" stopColor="#e8452c" />
            <stop offset="1" stopColor="#a52a1c" />
          </radialGradient>
        </defs>
        <ellipse cx="62" cy="74" rx="32" ry="30" fill="url(#chop-tomato-grad)" />
        <ellipse cx="50" cy="60" rx="8" ry="5" fill="#fff" opacity="0.3" transform="rotate(-25 50 60)" />
        <path d="M62 46 l-9 -3 l5 -5 l4 4 l4 -4 l5 5 z" fill="#4f9d3a" />
      </Layer>

      {/* The cleaver: its edge is at the bottom, and it comes down at x = 82 (blade 71 to 93). */}
      <Layer className="chop-knife">
        <defs>
          <linearGradient id="chop-steel" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#f4f7fa" />
            <stop offset="0.5" stopColor="#c3ccd6" />
            <stop offset="1" stopColor="#8e99a6" />
          </linearGradient>
        </defs>
        <g transform="translate(71 70)">
          <rect x="0" y="0" width="22" height="34" rx="3" fill="url(#chop-steel)" />
          <rect x="2" y="30" width="18" height="4" rx="2" fill="#fff" opacity="0.7" />
          <rect x="14" y="-18" width="7" height="20" rx="3" fill="#7a4a24" />
          <rect x="13" y="0" width="9" height="3" fill="#5c3517" />
        </g>
      </Layer>
    </div>
  );
}
