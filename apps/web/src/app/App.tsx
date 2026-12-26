import { lazy, Suspense, useEffect, useState } from 'react';
import type { RemoteHost } from '../features/play/remoteHost';
import { HomeScreen } from '../features/home/HomeScreen';
import { newlyUnlocked, unlockedLevels } from '../features/map/unlocks';
import { loadMotion } from '../components';
import { setSoundOn } from '../services/feedback';
import { loadProgress } from '../storage/progress';
import { ScreenWipe } from './ScreenWipe';

// Apply the saved sound setting before any screen asks for music.
setSoundOn(loadProgress().settings.sound);

/**
 * The map and the play screen both pull in Three.js, by far the biggest part of the app.
 * Loading them on demand keeps the first screen small (spec: playable in about 3 s on 4G).
 */
const loadPlay = () => import('../features/play/PlayScreen');
const loadMap = () => import('../features/map/MapScreen');
const loadLobby = () => import('../features/lobby/LobbyScreen');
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
  /** A co-op level run by the server; leaving closes its connection and goes Home. */
  | { kind: 'coop'; host: RemoteHost };

/** App shell: Home, then the road-trip map, then a level, then back to the map. */
export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });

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
        return <HomeScreen onPlay={() => setScreen({ kind: 'map', reveal: null })} onCoop={() => setScreen({ kind: 'lobby' })} />;
      case 'lobby':
        return <LobbyScreen onStart={(host) => setScreen({ kind: 'coop', host })} onExit={() => setScreen({ kind: 'home' })} />;
      case 'coop':
        return (
          <PlayScreen
            levelId={screen.host.level.id}
            coopHost={screen.host}
            onExit={() => {
              // The lobby opens its own connection, so this game's one is closed rather than reused.
              screen.host.close();
              setScreen({ kind: 'home' });
            }}
          />
        );
      case 'map':
        return (
          <MapScreen
            revealLevelId={screen.reveal}
            onHome={() => setScreen({ kind: 'home' })}
            onStart={(levelId) => setScreen({ kind: 'play', levelId, openBefore: unlockedLevels(loadProgress()) })}
          />
        );
      case 'play':
        return (
          <PlayScreen
            levelId={screen.levelId}
            onExit={() => setScreen({ kind: 'map', reveal: newlyUnlocked(screen.openBefore, unlockedLevels(loadProgress())) })}
          />
        );
    }
  };

  return (
    <div className="relative h-full overflow-hidden">
      <Suspense fallback={<Loading />}>{view()}</Suspense>
      <ScreenWipe screen={screen.kind} />
    </div>
  );
}
