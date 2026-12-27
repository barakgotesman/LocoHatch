import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { LEVEL_ORDER } from '@loco/shared';
import type { RemoteHost } from '../features/play/remoteHost';
import { HomeScreen } from '../features/home/HomeScreen';
import { newlyUnlocked, unlockedLevels } from '../features/map/unlocks';
import { loadMotion } from '../components';
import { applySettings } from '../services/applySettings';
import { loadProgress } from '../storage/progress';
import { ScreenWipe } from './ScreenWipe';
import type { WipeHandle } from './ScreenWipe';

// Apply the saved settings (sound, volumes, vibration, motion, quality) before any screen asks for music.
applySettings(loadProgress().settings);

/**
 * The map and the play screen both pull in Three.js, by far the biggest part of the app.
 * Loading them on demand keeps the first screen small (spec: playable in about 3 s on 4G).
 */
const loadPlay = () => import('../features/play/PlayScreen');
const loadMap = () => import('../features/map/MapScreen');
const loadLobby = () => import('../features/lobby/LobbyScreen');
const loadSettings = () => import('../features/settings/SettingsScreen');
const loadGuide = () => import('../features/guide/HowToPlayScreen');
const loadLegal = () => import('../features/legal/LegalScreen');
const SettingsScreen = lazy(async () => ({ default: (await loadSettings()).SettingsScreen }));
const HowToPlayScreen = lazy(async () => ({ default: (await loadGuide()).HowToPlayScreen }));
const LegalScreen = lazy(async () => ({ default: (await loadLegal()).LegalScreen }));
const LobbyScreen = lazy(async () => ({ default: (await loadLobby()).LobbyScreen }));
const PlayScreen = lazy(async () => ({ default: (await loadPlay()).PlayScreen }));
const MapScreen = lazy(async () => ({ default: (await loadMap()).MapScreen }));

/** Shown for the moment between a tap and a 3D chunk arriving. */
function Loading() {
  return (
    <div className="grid h-full place-items-center bg-navy" role="status" aria-label="Loading">
      <div className="size-14 animate-spin rounded-full border-[6px] border-stucco/20 border-t-coral motion-reduce:animate-none" />
    </div>
  );
}

type Screen =
  | { kind: 'home' }
  /** reveal: a level the last run opened; the map blows its clouds away. */
  | { kind: 'map'; reveal: string | null }
  /** openBefore: open levels when the run started, to spot a new unlock afterwards. */
  | { kind: 'play'; levelId: string; openBefore: ReadonlySet<string> }
  | { kind: 'lobby' }
  | { kind: 'settings' }
  /** from: where Back returns to. The pause menu opens the guide as an overlay instead (PlayScreen). */
  | { kind: 'howto'; from: 'home' | 'settings' }
  | { kind: 'legal'; doc: 'terms' | 'privacy' }
  /** A co-op level run by the server; leaving closes its connection and goes Home. */
  | { kind: 'coop'; host: RemoteHost };

/**
 * First screen. Dev builds accept `?level=N` to open level N straight away, for testing a level
 * without clicking through Home and the map; anything else starts at Home.
 * @returns the starting screen
 */
function initialScreen(): Screen {
  const id = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('level') : null;
  if (id && LEVEL_ORDER.includes(id)) return { kind: 'play', levelId: id, openBefore: unlockedLevels(loadProgress()) };
  return { kind: 'home' };
}

/** App shell: Home, then the road-trip map, then a level, then back to the map. */
export function App() {
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const wipe = useRef<WipeHandle>(null);
  const changing = useRef(false);

  /**
   * Change screen behind the wipe: bands sweep in, the screen is swapped while they hold, then
   * they sweep off. A second tap during the change is ignored, so two wipes never overlap.
   * @param next - the screen to show
   */
  const go = (next: Screen): void => {
    if (changing.current) return;
    changing.current = true;
    void (async () => {
      await wipe.current?.cover();
      setScreen(next);
      // After the new screen has had a frame to mount.
      requestAnimationFrame(() => {
        wipe.current?.reveal();
        changing.current = false;
      });
    })();
  };

  useEffect(() => {
    // The animation library is not part of the first load; fetch it as soon as the app is up.
    void loadMotion();
    // Warm the 3D chunks once the home screen is up, so the next taps are usually instant.
    const id = setTimeout(() => {
      void loadMap();
      void loadPlay();
    }, 300);
    return () => clearTimeout(id);
  }, []);

  const view = () => {
    switch (screen.kind) {
      case 'home':
        return (
          <HomeScreen
            onPlay={() => go({ kind: 'map', reveal: null })}
            onCoop={() => go({ kind: 'lobby' })}
            onSettings={() => go({ kind: 'settings' })}
            onHowTo={() => go({ kind: 'howto', from: 'home' })}
          />
        );
      case 'settings':
        return (
          <SettingsScreen
            onBack={() => go({ kind: 'home' })}
            onHowTo={() => go({ kind: 'howto', from: 'settings' })}
            onTerms={() => go({ kind: 'legal', doc: 'terms' })}
            onPrivacy={() => go({ kind: 'legal', doc: 'privacy' })}
          />
        );
      case 'howto':
        return <HowToPlayScreen onBack={() => go(screen.from === 'settings' ? { kind: 'settings' } : { kind: 'home' })} />;
      case 'legal':
        return <LegalScreen doc={screen.doc} onBack={() => go({ kind: 'settings' })} />;
      case 'lobby':
        return <LobbyScreen onStart={(host) => go({ kind: 'coop', host })} onExit={() => go({ kind: 'home' })} />;
      case 'coop':
        return (
          <PlayScreen
            levelId={screen.host.level.id}
            coopHost={screen.host}
            onExit={() => {
              // The lobby opens its own connection, so this game's one is closed rather than reused.
              screen.host.close();
              go({ kind: 'home' });
            }}
          />
        );
      case 'map':
        return (
          <MapScreen
            revealLevelId={screen.reveal}
            onHome={() => go({ kind: 'home' })}
            onStart={(levelId) => go({ kind: 'play', levelId, openBefore: unlockedLevels(loadProgress()) })}
          />
        );
      case 'play':
        return (
          <PlayScreen
            levelId={screen.levelId}
            onExit={() => go({ kind: 'map', reveal: newlyUnlocked(screen.openBefore, unlockedLevels(loadProgress())) })}
          />
        );
    }
  };

  return (
    <div className="relative h-full overflow-hidden">
      <Suspense fallback={<Loading />}>{view()}</Suspense>
      <ScreenWipe ref={wipe} />
    </div>
  );
}
