import { useEffect } from 'react';
import { LEVEL_ORDER } from '@loco/shared';
import { loadProgress } from '../../storage/progress';
import { playMusic, unlockAudio } from '../../services/feedback';

/**
 * Row of 0-3 stars.
 * @param props.stars - stars earned
 * @param props.size - Tailwind text size class
 */
function Stars({ stars, size }: { stars: number; size: string }) {
  return (
    <div className={`${size} tracking-widest`} aria-label={`${stars} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < stars ? 'text-amber-300' : 'text-white/25'}>★</span>
      ))}
    </div>
  );
}

/**
 * Home: a big Play button that continues the campaign, plus a row of level tiles.
 * Every level is open during the grey-box milestones; the road map and unlocks arrive in M5.
 * @param props.onPlay - start a level
 */
export function HomeScreen({ onPlay }: { onPlay: (levelId: string) => void }) {
  // Requested at once; it starts after the first tap, since mobile browsers block audio until then.
  useEffect(() => {
    playMusic('menu');
  }, []);
  const progress = loadProgress();
  const starsOf = (id: string): number => progress.levels[id]?.stars ?? 0;
  // Continue = the first level without a star yet, or the last level once all are cleared.
  const next = LEVEL_ORDER.find((id) => starsOf(id) === 0) ?? LEVEL_ORDER.at(-1) ?? '1';

  const play = (levelId: string): void => {
    // Audio may only start from a user gesture on mobile.
    unlockAudio();
    onPlay(levelId);
  };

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
        onClick={() => play(next)}
        className="grid h-28 w-28 place-items-center rounded-full bg-amber-400 text-5xl text-slate-900 shadow-xl active:scale-95"
        aria-label="Play"
      >
        ▶
      </button>
      <div className="flex flex-wrap justify-center gap-3">
        {LEVEL_ORDER.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => play(id)}
            aria-label={`Level ${id}`}
            className={`flex min-h-16 min-w-16 flex-col items-center justify-center rounded-2xl px-3 py-2 active:scale-95 ${id === next ? 'bg-white/25 ring-2 ring-amber-400' : 'bg-white/10'}`}
          >
            <span className="text-2xl font-black tabular-nums">{id}</span>
            <Stars stars={starsOf(id)} size="text-sm" />
          </button>
        ))}
      </div>
    </div>
  );
}
