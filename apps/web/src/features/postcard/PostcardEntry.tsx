import { lazy, Suspense, useMemo, useState } from 'react';
import { mixSeed, seedFromText } from '@loco/shared';
import type { SeatLook } from '@loco/shared';
import { chefsFromLooks } from './postcardChefs';
import { GlyphButton } from './postcardParts';

/** The sheet (and with it the 3D scene) is its own chunk, fetched only when a postcard is asked for. */
const PostcardSheet = lazy(async () => ({ default: (await import('./PostcardSheet')).PostcardSheet }));

/** What an entry point knows about a finished stop. */
export interface PostcardSource {
  levelId: string;
  stars: number;
  /** Final or best score of the run, mixed into the pose seed so each run has its own postcard. */
  score: number;
  /** What each seat looked like in the run (solo: the one chef), if known. */
  looks: readonly SeatLook[] | undefined;
  /** Number of chefs, used when `looks` is missing. */
  chefCount: number;
}

/**
 * Open the postcard sheet for a stop, on top of whatever screen is showing.
 * @param props.source - the stop and the run
 * @param props.onClose - close the sheet
 */
export function PostcardOverlay({ source, onClose }: { source: PostcardSource; onClose: () => void }) {
  const chefs = useMemo(() => chefsFromLooks(source.looks, source.chefCount), [source.looks, source.chefCount]);
  const seed = useMemo(() => mixSeed(seedFromText(source.levelId), source.score), [source.levelId, source.score]);
  return (
    <div className="absolute inset-0 z-50">
      <Suspense fallback={null}>
        <PostcardSheet levelId={source.levelId} stars={source.stars} seed={seed} chefs={chefs} onClose={onClose} />
      </Suspense>
    </div>
  );
}

/**
 * The results-screen entry: one camera button in the top-right corner, kept apart from the
 * results card so the two never share markup. Shows only for a run that earned a star.
 * @param props.source - the finished run
 */
export function ResultsPostcard({ source }: { source: PostcardSource }) {
  const [open, setOpen] = useState(false);
  if (source.stars < 1) return null;
  return (
    <>
      <div className="absolute right-3 z-40" style={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <GlyphButton glyph="camera" tone="primary" diameter={60} aria-label="Postcard" onClick={() => setOpen(true)} />
      </div>
      {open && <PostcardOverlay source={source} onClose={() => setOpen(false)} />}
    </>
  );
}
