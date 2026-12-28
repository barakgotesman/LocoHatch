import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { LEVEL_ORDER } from '@loco/shared';
import { Button, Icon, IconButton, Pill, useMotion } from '../../components';
import type { ChefLook } from '@loco/shared';
import { loadProgress, saveLook } from '../../storage/progress';
import { toggleMute } from '../../services/masterVolume';
import { playMusic, tapFeedback, truckArrivalFeedback, unlockAudio } from '../../services/feedback';
import { prefersReducedMotion } from '../../services/motionPref';
import { ARRIVAL_DELAY, ARRIVAL_SEC } from './arrival';
import { ChefPicker } from './ChefPicker';
import { ChopLoader } from './ChopLoader';
import { InstallButton } from '../install/InstallButton';

/**
 * The sunset sky shown while the 3D scene loads (and if it can never start): the scene's own
 * colours, so the fade-in reads as the same place coming into focus, not a different picture.
 */
const LOADING_SKY = `linear-gradient(to bottom, #fdecc8 0%, #ffc08a 45%, #f26b3a 72%, #1d2b4f 100%)`;

/** How long the loading screen takes to fade away once the scene is up, in ms (matches the duration-500 class). */
const LOADER_FADE_MS = 500;
// three.js stays out of the first paint: the loading screen (logo and a chopping tomato) shows at once and the 3D scene fades in over it.
const HomeScene = lazy(() => import('./HomeScene'));

/**
 * Keeps the title screen usable when the 3D scene cannot start (no WebGL, lost context): the
 * sunset sky and the DOM wordmark simply stay, and the loading screen is dropped via onFail.
 */
class SceneBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  override state = { failed: false };

  /** Tells the screen the scene is not coming, so it stops showing the loading screen. */
  override componentDidCatch(): void {
    this.props.onFail();
  }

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
 * The lockup's two words as SVG text with a fixed length, so both span exactly the same width
 * whatever face the phone ends up with.
 */
function LogoArt() {
  return (
    <svg viewBox="0 0 300 262" className="block w-full overflow-visible" fill="currentColor" fontWeight="900" aria-hidden>
      <text data-word x="0" y="128" fontSize="160" textLength="300" lengthAdjust="spacingAndGlyphs">
        LOCO
      </text>
      <text data-word x="0" y="258" fontSize="148" textLength="300" lengthAdjust="spacingAndGlyphs">
        HATCH
      </text>
    </svg>
  );
}

/** The poster lockup as the page heading, kept for screen readers once the 3D logo is up. */
function Wordmark() {
  return (
    <h1 className="m-0 w-full max-w-[min(74vw,310px,30vh)]" aria-label="Loco Hatch">
      <LogoArt />
    </h1>
  );
}

/**
 * Title screen: a 3D Tel Aviv sunset seafront (a logo and a chopping tomato stand in while it loads) with the logo, total stars, a sound toggle, and Play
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
  const [sound, setSound] = useState(progress.settings.master > 0);
  // True once the 3D scene is drawing; until then the loading screen covers the menu.
  const [sceneReady, setSceneReady] = useState(false);
  // True when the scene cannot start (no WebGL): the loading screen would wait forever, so it is dropped.
  const [sceneFailed, setSceneFailed] = useState(false);
  const loading = !sceneReady && !sceneFailed;
  // True once the truck has driven in and stopped; the menu waits for it so the buttons never appear over a moving truck.
  const [arrived, setArrived] = useState(false);
  const uiHidden = !arrived && !sceneFailed;
  // The truck's engine rolls in with it (only if the browser already allows audio, and not under reduced motion, where there is no drive-in).
  useEffect(() => {
    if (sceneReady && !prefersReducedMotion()) truckArrivalFeedback(ARRIVAL_DELAY, ARRIVAL_SEC);
  }, [sceneReady]);
  // The loading screen stays mounted while it fades away, then is removed so its animation stops running.
  const [loaderGone, setLoaderGone] = useState(false);
  useEffect(() => {
    if (loading) return undefined;
    const id = window.setTimeout(() => setLoaderGone(true), LOADER_FADE_MS + 100);
    return () => window.clearTimeout(id);
  }, [loading]);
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
    unlockAudio();
    // The button is a mute toggle over the master volume: off is master 0, on restores the last level.
    const next = toggleMute().master > 0;
    setSound(next);
    if (next) tapFeedback();
  };

  return (
    <div ref={root} className="relative flex h-full flex-col items-center overflow-hidden text-navy" style={{ background: LOADING_SKY }}>
      <SceneBoundary onFail={() => setSceneFailed(true)}>
        <Suspense fallback={null}>
          <div className={`absolute inset-0 transition-opacity duration-700 ${sceneReady ? 'opacity-100' : 'opacity-0'}`}>
            <HomeScene onReady={() => setSceneReady(true)} go={sceneReady} onArrived={() => setArrived(true)} look={look} zoomed={picking} onChefTap={() => setPicking(true)} />
          </div>
        </Suspense>
      </SceneBoundary>
      {/* The loading screen: the logo and a tomato being chopped. The menu below stays hidden until the scene is up, so nothing shows half-ready. */}
      {!loaderGone && (
        <div
          className={`absolute inset-0 z-20 flex flex-col items-center justify-center gap-6 px-6 transition-opacity duration-500 ${loading ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
          style={{ background: LOADING_SKY }}
          role="status"
          aria-label="Loading"
        >
          <div className="w-full max-w-[min(70vw,300px,28vh)]">
            <LogoArt />
          </div>
          <ChopLoader className="w-[min(60vw,250px,32vh)]" />
        </div>
      )}

      {/* While the chef picker is open the menu fades out and cannot be tapped. */}
      <div className={`contents [&>*]:transition-opacity [&>*]:duration-300 ${picking || uiHidden ? '[&>*]:pointer-events-none [&>*]:opacity-0' : ''} ${uiHidden ? '[&>*]:invisible' : ''}`}>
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

      {/* The DOM wordmark is only the visible logo when the 3D scene cannot start; otherwise it is the heading for screen readers. */}
      <div className={`relative z-10 flex w-full justify-center px-6 pt-3 transition-opacity duration-500 ${sceneFailed ? 'opacity-100' : 'opacity-0'}`}>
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
