import { useEffect } from 'react';
import { LEVEL_ORDER } from '@loco/shared';
import { loadProgress } from '../../storage/progress';
import { playMusic, unlockAudio } from '../../services/feedback';

/**
 * Title screen: the logo, one big Play button that opens the road-trip map, and the total stars
 * earned so far. Levels are picked on the map.
 * @param props.onPlay - open the map
 */
export function HomeScreen({ onPlay }: { onPlay: () => void }) {
  // Requested at once; it starts after the first tap, since mobile browsers block audio until then.
  useEffect(() => {
    playMusic('menu');
  }, []);
  const progress = loadProgress();
  const stars = LEVEL_ORDER.reduce((n, id) => n + (progress.levels[id]?.stars ?? 0), 0);

  return (
    <div
      className="flex h-full flex-col items-center justify-center gap-8 px-4"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="text-center">
        <div className="text-6xl font-black tracking-tight text-amber-300">LOCO</div>
        <div className="text-6xl font-black tracking-tight">HATCH</div>
      </div>
      <button
        type="button"
        onClick={() => {
          // Audio may only start from a user gesture on mobile.
          unlockAudio();
          onPlay();
        }}
        className="grid h-28 w-28 place-items-center rounded-full bg-amber-400 text-5xl text-slate-900 shadow-xl active:scale-95"
        aria-label="Play"
      >
        ▶
      </button>
      <div className="text-2xl font-bold tabular-nums text-amber-300" aria-label={`${stars} of ${LEVEL_ORDER.length * 3} stars`}>
        ★ {stars}
        <span className="text-white/40"> / {LEVEL_ORDER.length * 3}</span>
      </div>
    </div>
  );
}
