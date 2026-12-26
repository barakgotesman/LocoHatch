import { useState } from 'react';
import { HomeScreen } from '../features/home/HomeScreen';
import { PlayScreen } from '../features/play/PlayScreen';

/** App shell: switches between home and play. A router arrives with the level map. */
export function App() {
  const [levelId, setLevelId] = useState<string | null>(null);
  return levelId ? <PlayScreen levelId={levelId} onExit={() => setLevelId(null)} /> : <HomeScreen onPlay={setLevelId} />;
}
