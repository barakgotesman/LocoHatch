import { lazy, Suspense, useEffect, useState } from 'react';
import { HomeScreen } from '../features/home/HomeScreen';
import { setSoundOn } from '../services/feedback';
import { loadProgress } from '../storage/progress';

// Apply the saved sound setting before any screen asks for music.
setSoundOn(loadProgress().settings.sound);

/**
 * The play screen pulls in Three.js and the whole 3D scene, by far the biggest part of the app.
 * Loading it on demand keeps the first screen small (spec: playable in about 3 s on 4G).
 */
const loadPlay = () => import('../features/play/PlayScreen');
const PlayScreen = lazy(async () => ({ default: (await loadPlay()).PlayScreen }));

/** Shown for the moment between tapping Play and the 3D chunk arriving. */
function Loading() {
  return (
    <div className="grid h-full place-items-center" role="status" aria-label="Loading">
      <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/20 border-t-amber-400 motion-reduce:animate-none" />
    </div>
  );
}

/** App shell: switches between home and play. A router arrives with the level map. */
export function App() {
  const [levelId, setLevelId] = useState<string | null>(null);

  useEffect(() => {
    // Warm the 3D chunk once the home screen is up, so tapping Play is usually instant.
    const id = setTimeout(() => void loadPlay(), 300);
    return () => clearTimeout(id);
  }, []);

  if (!levelId) return <HomeScreen onPlay={setLevelId} />;
  return (
    <Suspense fallback={<Loading />}>
      <PlayScreen levelId={levelId} onExit={() => setLevelId(null)} />
    </Suspense>
  );
}
