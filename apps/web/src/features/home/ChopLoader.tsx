/** One loop of the chopping animation, in seconds. Three chops land at 10%, 43% and 77% of it. */
const LOOP_SEC = 3.6;

/**
 * Every rule for the loader. Motion lives behind `no-preference`, so with reduced motion the
 * base styles are the picture: a half-chopped tomato, three slices and the knife raised.
 */
const CSS = `
.chop-tomato { transform-origin: 30px 74px; transform: scaleX(0.55); }
.chop-knife { transform: translate(0, -34px); }
.chop-slice { transform-box: fill-box; transform-origin: center bottom; }
@media (prefers-reduced-motion: no-preference) {
  .chop-tomato { animation: chop-tomato ${LOOP_SEC}s linear infinite; }
  .chop-knife { animation: chop-knife ${LOOP_SEC}s ease-in-out infinite; }
  .chop-slice-1 { animation: chop-slice-1 ${LOOP_SEC}s linear infinite; }
  .chop-slice-2 { animation: chop-slice-2 ${LOOP_SEC}s linear infinite; }
  .chop-slice-3 { animation: chop-slice-3 ${LOOP_SEC}s linear infinite; }
}
/* The tomato loses a slice width at each chop (the right edge moves from 94 to 82, 70, 58) and is whole again at the loop's end. */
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
  0% { transform: translate(0, -34px); }
  10% { transform: translate(0, 0); }
  20% { transform: translate(0, -34px); }
  30% { transform: translate(-12px, -34px); }
  43% { transform: translate(-12px, 0); }
  53% { transform: translate(-12px, -34px); }
  65% { transform: translate(-24px, -34px); }
  77% { transform: translate(-24px, 0); }
  87% { transform: translate(-24px, -34px); }
  100% { transform: translate(0, -34px); }
}
@keyframes chop-slice-1 {
  0%, 9.9% { opacity: 0; transform: translate(-10px, -12px) scale(0.6); }
  15% { opacity: 1; transform: translate(0, 0) scale(1); }
  94% { opacity: 1; }
  98%, 100% { opacity: 0; }
}
@keyframes chop-slice-2 {
  0%, 42.9% { opacity: 0; transform: translate(-22px, -12px) scale(0.6); }
  48% { opacity: 1; transform: translate(0, 0) scale(1); }
  94% { opacity: 1; }
  98%, 100% { opacity: 0; }
}
@keyframes chop-slice-3 {
  0%, 76.9% { opacity: 0; transform: translate(-34px, -12px) scale(0.6); }
  82% { opacity: 1; transform: translate(0, 0) scale(1); }
  94% { opacity: 1; }
  98%, 100% { opacity: 0; }
}`;

/** Where the three slices come to rest on the board (x of their centre). */
const SLICE_X = [108, 122, 136] as const;

/**
 * A wordless loading animation: a cleaver chops a tomato into slices on a wooden board, over and
 * over. Flat SVG with gradients for volume, so it draws on the very first frame, before three.js
 * has loaded. Decorative: the screen that owns it announces the loading state.
 * @param props.className - sizing classes for the svg
 */
export function ChopLoader({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 180 140" className={className} aria-hidden>
      <style>{CSS}</style>
      <defs>
        <radialGradient id="chop-tomato" cx="38%" cy="32%" r="75%">
          <stop offset="0" stopColor="#ff8a6e" />
          <stop offset="0.55" stopColor="#e8452c" />
          <stop offset="1" stopColor="#a52a1c" />
        </radialGradient>
        <radialGradient id="chop-slice" cx="40%" cy="30%" r="80%">
          <stop offset="0" stopColor="#ff9c82" />
          <stop offset="0.6" stopColor="#ee5a3e" />
          <stop offset="1" stopColor="#b8301f" />
        </radialGradient>
        <linearGradient id="chop-board" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e9b877" />
          <stop offset="1" stopColor="#b9813f" />
        </linearGradient>
        <linearGradient id="chop-steel" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#f4f7fa" />
          <stop offset="0.5" stopColor="#c3ccd6" />
          <stop offset="1" stopColor="#8e99a6" />
        </linearGradient>
      </defs>

      {/* Board with a soft shadow under it. */}
      <ellipse cx="90" cy="124" rx="78" ry="6" fill="#1d2b4f" opacity="0.18" />
      <rect x="12" y="104" width="156" height="16" rx="6" fill="url(#chop-board)" />
      <rect x="12" y="104" width="156" height="4" rx="2" fill="#fff" opacity="0.28" />

      {SLICE_X.map((x, i) => (
        <g key={x} className={`chop-slice chop-slice-${i + 1}`}>
          <ellipse cx={x} cy="75" rx="5.5" ry="29" fill="url(#chop-slice)" />
          <ellipse cx={x + 0.5} cy="76" rx="2.6" ry="21" fill="#ffb09a" opacity="0.55" />
        </g>
      ))}

      <g className="chop-tomato">
        <ellipse cx="62" cy="74" rx="32" ry="30" fill="url(#chop-tomato)" />
        <ellipse cx="50" cy="60" rx="8" ry="5" fill="#fff" opacity="0.3" transform="rotate(-25 50 60)" />
        <path d="M62 46 l-9 -3 l5 -5 l4 4 l4 -4 l5 5 z" fill="#4f9d3a" />
      </g>

      {/* The cleaver: its edge is at the bottom, and it comes down at x = 82 (blade 71 to 93). */}
      <g transform="translate(71 70)">
        <g className="chop-knife">
          <rect x="0" y="0" width="22" height="34" rx="3" fill="url(#chop-steel)" />
          <rect x="2" y="30" width="18" height="4" rx="2" fill="#fff" opacity="0.7" />
          <rect x="14" y="-18" width="7" height="20" rx="3" fill="#7a4a24" />
          <rect x="13" y="0" width="9" height="3" fill="#5c3517" />
        </g>
      </g>
    </svg>
  );
}
