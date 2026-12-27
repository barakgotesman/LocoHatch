import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { LEVEL_ORDER } from '@loco/shared';
import { Button, Icon, IconButton, Pill, useMotion } from '../../components';
import type { ChefLook } from '@loco/shared';
import { loadProgress, saveLook, saveSoundSetting } from '../../storage/progress';
import { playMusic, setSoundOn, tapFeedback, unlockAudio } from '../../services/feedback';
import { ChefPicker } from './ChefPicker';
import { PosterArt } from './PosterArt';
import { InstallButton } from '../install/InstallButton';

/**
 * The poster's own colours as horizontal bands, so on a window wider than the poster the sky, sea,
 * promenade and sand carry on sideways. The poster is bottom-anchored and 76% of the window tall,
 * so a poster row y (of 590) sits at 100 - (590 - y) / 590 * 76 percent of the window height.
 */
const POSTER_BANDS = `linear-gradient(to bottom,
  #fdecc8 0 47.2%, #fbdcae 47.2% 53.9%, #ffc08a 53.9% 61.6%, #2bb7c4 61.6% 66%,
  #14708f 66% 73.7%, #f6f1e6 73.7% 77.1%, #ebd3a0 77.1% 100%)`;

/** How long the 3D scene takes to crossfade in over the poster placeholder, in ms (matches the duration-700 class). */
const SCENE_FADE_MS = 700;
/** How long the showroom backdrop takes to fade in or out, in ms. */
const SHOWROOM_FADE_MS = 600;
/**
 * The showroom backdrop in the poster's colours: a sunset spotlight on a coral-to-navy wall, soft
 * bokeh dots, and a vignette. One element, no images.
 */
const SHOWROOM_BG = `radial-gradient(circle at 20% 22%, rgba(255,226,160,0.55) 0 3%, transparent 3.5%),
  radial-gradient(circle at 82% 30%, rgba(255,226,160,0.4) 0 4.5%, transparent 5%),
  radial-gradient(circle at 70% 12%, rgba(43,183,196,0.5) 0 2.5%, transparent 3%),
  radial-gradient(circle at 12% 60%, rgba(255,192,138,0.45) 0 5%, transparent 5.5%),
  radial-gradient(ellipse at 50% 38%, rgba(0,0,0,0) 45%, rgba(17,26,51,0.65) 100%),
  radial-gradient(ellipse at 50% 38%, #ffc08a 0%, #f26b3a 38%, #1d2b4f 100%)`;

// three.js stays out of the first paint: the poster placeholder shows at once and the 3D scene fades in over it.
const HomeScene = lazy(() => import('./HomeScene'));

/**
 * Keeps the title screen usable when the 3D scene cannot start (no WebGL, lost context): the
 * poster and the DOM wordmark simply stay.
 */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  /** @returns the failed flag so the next render drops the scene */
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  /** @returns the scene, or nothing once it has failed */
  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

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
 * Title screen: a 3D Tel Aviv sunset seafront (a poster stands in while it loads) with the logo, total stars, a sound toggle, and Play
 * and co-op in the thumb zone. Levels are picked on the map after Play.
 * @param props.onPlay - open the road-trip map
 * @param props.onCoop - open the co-op lobby; the button is shown disabled until the app wires it
 * @param props.onSettings - open Settings (the gear beside the sound toggle)
 * @param props.onHowTo - open How to play (the ? beside Together)
 */
export function HomeScreen({ onPlay, onCoop, onSettings, onHowTo }: { onPlay: () => void; onCoop?: () => void; onSettings?: () => void; onHowTo?: () => void }) {
  // Requested at once; it starts after the first tap, since mobile browsers block audio until then.
  useEffect(() => {
    playMusic('menu');
  }, []);
  const [progress] = useState(loadProgress);
  const [sound, setSound] = useState(progress.settings.sound);
  // True once the 3D scene is drawing; until then (and if it never starts) the poster stands in.
  const [sceneReady, setSceneReady] = useState(false);
  // The poster is only the loading placeholder: it is dropped from the DOM once the 3D scene has crossfaded in over it.
  const [posterShown, setPosterShown] = useState(true);
  useEffect(() => {
    if (!sceneReady) return undefined;
    const id = window.setTimeout(() => setPosterShown(false), SCENE_FADE_MS + 100);
    return () => window.clearTimeout(id);
  }, [sceneReady]);
  // The wardrobe: the chef skin and hat colour used in solo runs (and offered first in co-op).
  const [look, setLook] = useState<ChefLook>(progress.look);
  // True while the camera is zoomed in on the truck's chef and the picker is showing.
  const [picking, setPicking] = useState(false);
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
    <div ref={root} className="relative flex h-full flex-col items-center overflow-hidden text-navy" style={{ background: POSTER_BANDS }}>
      {/* The poster keeps its shape and is scaled by window height; bands of its own colours (above) carry it to the edges. */}
      {posterShown && (
        <PosterArt
          truck
          className="pointer-events-none absolute bottom-0 left-1/2 h-[76%] w-auto max-w-none -translate-x-1/2 [-webkit-mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)] [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"
        />
      )}
      {/* The chef showroom: a warm spotlit wall that fades in over the poster when the picker opens. */}
      <div className={`pointer-events-none absolute inset-0 transition-opacity motion-reduce:!duration-150 ${picking ? 'opacity-100' : 'opacity-0'}`} style={{ background: SHOWROOM_BG, transitionDuration: `${SHOWROOM_FADE_MS}ms` }} aria-hidden />
      <SceneBoundary>
        <Suspense fallback={null}>
          <div className={`absolute inset-0 transition-opacity duration-700 ${sceneReady ? 'opacity-100' : 'opacity-0'}`}>
            <HomeScene onReady={() => setSceneReady(true)} look={look} zoomed={picking} onChefTap={() => setPicking(true)} />
          </div>
        </Suspense>
      </SceneBoundary>

      {/* While the chef picker is open the menu fades out and cannot be tapped. */}
      <div className={`contents [&>*]:transition-opacity [&>*]:duration-300 ${picking ? '[&>*]:pointer-events-none [&>*]:opacity-0' : ''}`}>
      <InstallButton />
      {/* Top bar: progress on the left, sound on the right, both clear of the notch. */}
      <div className="relative z-10 flex w-full max-w-md items-center justify-between px-4 landscape:max-w-none landscape:px-8" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <Pill label={`${stars} of ${maxStars} stars`}>
          <Icon name="star" className="size-6 text-gold" />
          <span>
            {stars}
            <span className="opacity-60"> / {maxStars}</span>
          </span>
        </Pill>
        <div className="flex items-center gap-2">
          <IconButton icon="chefHat" tone="navy" aria-label="Chef" diameter={52} onClick={() => setPicking(true)} />
          {onSettings && <IconButton icon="gear" tone="navy" aria-label="Settings" diameter={52} onClick={onSettings} />}
          <IconButton icon={sound ? 'soundOn' : 'soundOff'} tone="navy" aria-label={sound ? 'Sound on' : 'Sound off'} aria-pressed={sound} diameter={52} onClick={toggleSound} />
        </div>
      </div>

      {/* The DOM wordmark is the logo until the 3D one is up, and stays as the heading for screen readers. */}
      <div className={`relative z-10 flex w-full justify-center px-6 pt-3 transition-opacity duration-500 ${sceneReady ? 'opacity-0' : 'opacity-100'}`}>
        <Wordmark />
      </div>

      <div
        // On a wide window the buttons sit bottom-left instead of dead centre, so the 3D truck is not covered.
        className="relative z-10 mt-auto flex w-full max-w-[340px] flex-col items-stretch gap-3 px-4 landscape:absolute landscape:bottom-0 landscape:left-[max(24px,5vw)] landscape:mt-0 landscape:w-[300px] landscape:px-0"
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
        <div data-rise className="flex items-center gap-3">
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
          {onHowTo && <IconButton icon="help" tone="sea" aria-label="How to play" diameter={56} onClick={onHowTo} />}
        </div>
      </div>

      </div>
      {picking && <ChefPicker look={look} onChange={changeLook} onClose={() => setPicking(false)} />}
    </div>
  );
}
