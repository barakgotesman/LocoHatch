import { lazy, Suspense, useEffect, useState } from 'react';
import { HomeScreen } from '../features/home/HomeScreen';
import { newlyUnlocked, unlockedLevels } from '../features/map/unlocks';
import { setSoundOn } from '../services/feedback';
import { loadProgress } from '../storage/progress';

// Apply the saved sound setting before any screen asks for music.
setSoundOn(loadProgress().settings.sound);

/**
 * The map and the play screen both pull in Three.js, by far the biggest part of the app.
 * Loading them on demand keeps the first screen small (spec: playable in about 3 s on 4G).
 */
const loadPlay = () => import('../features/play/PlayScreen');
const loadMap = () => import('../features/map/MapScreen');
const PlayScreen = lazy(async () => ({ default: (await loadPlay()).PlayScreen }));
const MapScreen = lazy(async () => ({ default: (await loadMap()).MapScreen }));

/** Shown for the moment between a tap and a 3D chunk arriving. */
function Loading() {
  return (
    <div className="grid h-full place-items-center" role="status" aria-label="Loading">
      <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/20 border-t-amber-400 motion-reduce:animate-none" />
    </div>
  );
}

type Screen =
  | { kind: 'home' }
  /** reveal: a level the last run opened; the map blows its clouds away. */
  | { kind: 'map'; reveal: string | null }
  /** openBefore: open levels when the run started, to spot a new unlock afterwards. */
  | { kind: 'play'; levelId: string; openBefore: ReadonlySet<string> };

/** App shell: Home, then the road-trip map, then a level, then back to the map. */
export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });

  useEffect(() => {
    // Warm the 3D chunks once the home screen is up, so the next taps are usually instant.
    const id = setTimeout(() => {
      void loadMap();
      void loadPlay();
    }, 300);
    return () => clearTimeout(id);
  }, []);

  if (screen.kind === 'home') return <HomeScreen onPlay={() => setScreen({ kind: 'map', reveal: null })} />;

  return (
    <Suspense fallback={<Loading />}>
      {screen.kind === 'map' ? (
        <MapScreen
          revealLevelId={screen.reveal}
          onHome={() => setScreen({ kind: 'home' })}
          onStart={(levelId) => setScreen({ kind: 'play', levelId, openBefore: unlockedLevels(loadProgress()) })}
        />
      ) : (
        <PlayScreen
          levelId={screen.levelId}
          onExit={() => setScreen({ kind: 'map', reveal: newlyUnlocked(screen.openBefore, unlockedLevels(loadProgress())) })}
        />
      )}
    </Suspense>
  );
}
