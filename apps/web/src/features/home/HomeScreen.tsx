import { loadProgress } from '../../storage/progress';
import { unlockAudio } from '../../services/feedback';

/**
 * Home: one big Play button for now. The level map arrives with the campaign (M5).
 * @param props.onPlay - start level 1
 */
export function HomeScreen({ onPlay }: { onPlay: (levelId: string) => void }) {
  const stars = loadProgress().levels['1']?.stars ?? 0;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-8 px-6">
      <div className="text-center">
        <div className="text-6xl font-black tracking-tight text-amber-300">LOCO</div>
        <div className="text-6xl font-black tracking-tight">HATCH</div>
      </div>
      <button
        type="button"
        onClick={() => {
          // Audio may only start from a user gesture on mobile.
          unlockAudio();
          onPlay('1');
        }}
        className="grid h-28 w-28 place-items-center rounded-full bg-amber-400 text-5xl text-slate-900 shadow-xl active:scale-95"
        aria-label="Play"
      >
        ▶
      </button>
      <div className="text-3xl tracking-widest" aria-label={`${stars} of 3 stars`}>
        {[0, 1, 2].map((i) => (
          <span key={i} className={i < stars ? 'text-amber-300' : 'text-white/25'}>★</span>
        ))}
      </div>
    </div>
  );
}
