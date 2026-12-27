import { useEffect, useRef, useState } from 'react';
import { LEVEL_ORDER } from '@loco/shared';
import { Button, Icon, IconButton, Pill, useMotion } from '../../components';
import type { ChefLook } from '@loco/shared';
import { loadProgress, saveLook, saveSoundSetting } from '../../storage/progress';
import { playMusic, setSoundOn, tapFeedback, unlockAudio } from '../../services/feedback';
import { SkinModal } from '../skins/SkinPicker';
import { PosterArt } from './PosterArt';

/**
 * The poster lockup. SVG text with a fixed length, so both words span exactly the same width
 * whatever face the phone ends up with.
 */
function Wordmark() {
  return (
    <h1 className="m-0 w-full max-w-[min(74vw,310px,30vh)]" aria-label="Loco Hatch">
      <svg viewBox="0 0 300 262" className="block w-full overflow-visible" fill="currentColor" fontWeight="900" aria-hidden>
        <text data-word x="0" y="128" fontSize="160" textLength="300" lengthAdjust="spacingAndGlyphs">
          LOCO
        </text>
        <text data-word x="0" y="258" fontSize="148" textLength="300" lengthAdjust="spacingAndGlyphs">
          HATCH
        </text>
      </svg>
    </h1>
  );
}

/**
 * Title screen: a Tel Aviv travel poster with the wordmark, total stars, a sound toggle, and Play
 * and co-op in the thumb zone. Levels are picked on the map after Play.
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
  // The wardrobe: the chef skin and hat colour used in solo runs (and offered first in co-op).
  const [look, setLook] = useState<ChefLook>(progress.look);
  const [wardrobe, setWardrobe] = useState(false);
  const stars = LEVEL_ORDER.reduce((n, id) => n + (progress.levels[id]?.stars ?? 0), 0);
  const maxStars = LEVEL_ORDER.length * 3;

  // Plays when coming back to Home. On the very first paint GSAP is not loaded yet, by design.
  const root = useRef<HTMLDivElement>(null);
  useMotion(root, (gsap) => {
    gsap.from('[data-word]', { y: 40, opacity: 0, duration: 0.6, ease: 'expo.out', stagger: 0.08 });
    gsap.from('[data-rise]', { y: 50, opacity: 0, duration: 0.5, ease: 'back.out(1.4)', stagger: 0.08, delay: 0.15 });
  });

  const changeLook = (next: ChefLook): void => {
    setLook(next);
    saveLook(next);
  };

  const toggleSound = (): void => {
    const next = !sound;
    unlockAudio();
    setSound(next);
    setSoundOn(next);
    saveSoundSetting(next);
    if (next) tapFeedback();
  };

  return (
    <div ref={root} className="relative flex h-full flex-col items-center overflow-hidden bg-[#fdecc8] text-navy">
      <PosterArt className="pointer-events-none absolute inset-x-0 bottom-0 h-[76%] w-full" />

      {/* Top bar: progress on the left, sound on the right, both clear of the notch. */}
      <div className="relative z-10 flex w-full max-w-md items-center justify-between px-4" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <Pill label={`${stars} of ${maxStars} stars`}>
          <Icon name="star" className="size-6 text-gold" />
          <span>
            {stars}
            <span className="opacity-60"> / {maxStars}</span>
          </span>
        </Pill>
        <div className="flex items-center gap-2">
          <IconButton icon="chefHat" tone="navy" aria-label="Chef" diameter={52} onClick={() => setWardrobe(true)} />
        <IconButton icon={sound ? 'soundOn' : 'soundOff'} tone="navy" aria-label={sound ? 'Sound on' : 'Sound off'} aria-pressed={sound} diameter={52} onClick={toggleSound} />
        </div>
      </div>

      <div className="relative z-10 flex w-full justify-center px-6 pt-3">
        <Wordmark />
      </div>

      <div
        className="relative z-10 mt-auto flex w-full max-w-[340px] flex-col items-stretch gap-3 px-4"
        style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}
      >
        <div data-rise>
          <Button
            tone="primary"
            size="xl"
            icon="play"
            block
            onClick={() => {
              // Audio may only start from a user gesture on mobile.
              unlockAudio();
              onPlay();
            }}
          >
            Play
          </Button>
        </div>
        <div data-rise className="pr-10">
          <Button
            tone="navy"
            icon="together"
            block
            // Inviting even before co-op is wired: aria-disabled keeps the bright face (a native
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

      {wardrobe && <SkinModal look={look} seat="red" onChange={changeLook} onClose={() => setWardrobe(false)} />}
    </div>
  );
}
