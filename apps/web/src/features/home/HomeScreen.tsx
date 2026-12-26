import { useEffect, useState } from 'react';
import { LEVEL_ORDER } from '@loco/shared';
import { Button, Icon, IconButton, Pill } from '../../components';
import { loadProgress, saveSoundSetting } from '../../storage/progress';
import { playMusic, setSoundOn, tapFeedback, unlockAudio } from '../../services/feedback';
import { TruckArt } from './TruckArt';

/** Bulb colours along the string light, repeating. Decorative only. */
const BULBS = ['#ffc857', '#ff4f81', '#3fd38a', '#3aa6ff'];

/**
 * A sagging string of party bulbs across the top of the screen, like the lights strung around the
 * truck in the 3D scene. Every third bulb twinkles (off under reduced motion).
 */
function StringLights() {
  const count = 11;
  // Bulbs hang from a shallow parabola: highest at the edges, lowest in the middle.
  const sag = (t: number): number => 14 + 26 * (1 - (2 * t - 1) ** 2);
  return (
    <svg viewBox="0 0 400 64" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-0 h-16 w-full" aria-hidden>
      <path d="M-4 12 Q200 70 404 12" fill="none" stroke="#0a0816" strokeWidth="3" />
      {Array.from({ length: count }, (_, i) => {
        const t = (i + 0.5) / count;
        const x = t * 400;
        const y = sag(t);
        return (
          <g key={i} className={i % 3 === 1 ? 'animate-twinkle' : ''} style={{ animationDelay: `${i * 210}ms` }}>
            <rect x={x - 3} y={y - 2} width="6" height="6" rx="1.5" fill="#0a0816" />
            <ellipse cx={x} cy={y + 9} rx="6" ry="8" fill={BULBS[i % BULBS.length]} stroke="#1b1433" strokeWidth="2.5" />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * A crescent moon and a few stars in the sky above the logo, so the night is not an empty field.
 * Stars twinkle (off under reduced motion).
 */
function Moon() {
  return (
    <svg viewBox="0 0 120 80" className="pointer-events-none absolute right-1 top-2 w-24" aria-hidden>
      <path d="M78 10a30 30 0 1 0 24 42A25 25 0 0 1 78 10Z" fill="#ffe7a8" stroke="#1b1433" strokeWidth="4" strokeLinejoin="round" />
      {([[16, 22], [40, 8], [24, 56]] as const).map(([x, y], i) => (
        <path key={i} className="animate-twinkle" style={{ animationDelay: `${i * 500}ms` }} d={`M${x} ${y - 6}l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z`} fill="#fff8ea" />
      ))}
    </svg>
  );
}

/**
 * Title screen: the sign-painted logo, the truck with Play sitting in its open hatch, total stars,
 * a sound toggle, and the co-op entry. Levels are picked on the map after Play.
 * @param props.onPlay - open the road-trip map
 * @param props.onCoop - open the co-op lobby; the button is shown disabled until the app wires it
 */
export function HomeScreen({ onPlay, onCoop }: { onPlay: () => void; onCoop?: () => void }) {
  // Requested at once; it starts after the first tap, since mobile browsers block audio until then.
  useEffect(() => {
    playMusic('menu');
  }, []);
  const [progress] = useState(loadProgress);
  const [sound, setSound] = useState(progress.settings.sound);
  const stars = LEVEL_ORDER.reduce((n, id) => n + (progress.levels[id]?.stars ?? 0), 0);
  const maxStars = LEVEL_ORDER.length * 3;

  const toggleSound = (): void => {
    const next = !sound;
    unlockAudio();
    setSound(next);
    setSoundOn(next);
    saveSoundSetting(next);
    if (next) tapFeedback();
  };

  return (
    <div className="relative flex h-full flex-col items-center overflow-hidden bg-night px-4" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}>
      <StringLights />

      {/* Top bar: progress on the left, sound on the right, both clear of the notch. */}
      <div className="relative z-10 flex w-full max-w-md items-start justify-between" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 56px)' }}>
        <Pill label={`${stars} of ${maxStars} stars`}>
          <Icon name="star" className="size-6 text-primary" />
          <span>{stars}</span>
          <span className="text-paper/50">/ {maxStars}</span>
        </Pill>
        <IconButton icon={sound ? 'soundOn' : 'soundOff'} aria-label={sound ? 'Sound on' : 'Sound off'} aria-pressed={sound} diameter={52} onClick={toggleSound} />
      </div>

      {/* Logo and truck share one vertically centred group, so no empty band opens between them
          on tall phones: the spare height goes above and below the group instead. */}
      <div className="relative z-10 flex w-full flex-1 flex-col items-center justify-center gap-2 pt-16">
      <Moon />
      {/* Logo: LOCO in trim-yellow letters, HATCH on a tilted pink sign board. */}
      <h1 className="relative flex animate-pop-in flex-col items-center" aria-label="Loco Hatch">
        <span className="ink-stroke text-[6.5rem] leading-[0.85] tracking-[-0.02em] text-primary" aria-hidden>
          LOCO
        </span>
        <span
          className="-mt-1 -rotate-3 rounded-2xl border-[4px] border-ink bg-accent px-5 pb-1 pt-2 text-[3.25rem] leading-none tracking-[0.04em] text-paper shadow-[0_6px_0_0_var(--color-ink)]"
          aria-hidden
        >
          HATCH
        </span>
      </h1>

      {/* The truck, with Play set into its open hatch. */}
      <div className="relative w-full max-w-[400px]">
        <TruckArt className="w-full animate-rise-in" />
        {/* The entrance animates this wrapper, not the button: a held animation transform would
            override the button's own press-down transform. */}
        <div className="absolute left-[43.8%] top-[47%] -translate-x-1/2 -translate-y-1/2 animate-pop-in [animation-delay:160ms]">
          <IconButton
            icon="play"
            tone="primary"
            diameter={112}
            aria-label="Play"
            onClick={() => {
              // Audio may only start from a user gesture on mobile.
              unlockAudio();
              onPlay();
            }}
          />
        </div>
      </div>
      </div>

      <div className="relative z-10 mt-4 w-full max-w-[300px] animate-rise-in [animation-delay:220ms]">
        <Button
          tone="truck"
          size="lg"
          icon="together"
          block
          // Inviting even before co-op is wired: aria-disabled keeps the bright toy face (a native
          // disabled attribute would grey it out) while screen readers still hear it is unavailable.
          aria-disabled={!onCoop}
          onClick={() => {
            unlockAudio();
            onCoop?.();
          }}
        >
          Together
        </Button>
      </div>
    </div>
  );
}
