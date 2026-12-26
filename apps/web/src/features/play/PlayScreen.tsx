import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gapToNextStar, introCards, starsFor } from '@loco/shared';
import type { GameEvent, GameState } from '@loco/shared';
import { GameScene } from '../../rendering/Scene';
import {
  countdownFeedback,
  duckMusic,
  eventFeedback,
  playMusic,
  setLoopsMuted,
  setMusicRush,
  setSoundOn,
  stopAllLoops,
  stopMusic,
} from '../../services/feedback';
import { hasSeenIntro, loadProgress, markIntroSeen, recordResult, saveSoundSetting } from '../../storage/progress';
import { IntroModal } from '../tutorial/IntroModal';
import { Hud } from './Hud';
import { LocalHost } from './host';
import { useHud } from './hudStore';

/** Big round button used in menus. */
function MenuButton({
  children,
  onClick,
  primary = false,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  primary?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`min-h-14 min-w-14 rounded-2xl px-6 py-3 text-xl font-bold active:scale-95 ${primary ? 'bg-amber-400 text-slate-900' : 'bg-white/15 text-white'}`}
    >
      {children}
    </button>
  );
}

/**
 * One attempt at a level. Remounted (via `key`) for every retry so nothing leaks between runs.
 * @param props.levelId - level to play
 * @param props.onRetry - start a fresh attempt
 * @param props.onExit - back to the home screen
 */
function PlayRun({ levelId, onRetry, onExit }: { levelId: string; onRetry: () => void; onExit: () => void }) {
  // The seed makes the order list repeatable in tests; solo play just picks a random one.
  const host = useMemo(() => new LocalHost(levelId, Math.floor(Math.random() * 2 ** 31)), [levelId]);
  const paused = useHud((s) => s.paused);
  const finished = useHud((s) => s.finished);
  const [sound, setSound] = useState(() => loadProgress().settings.sound);
  const [result, setResult] = useState<{ score: number; stars: number; gap: number | null; best: boolean } | null>(null);
  const saved = useRef(false);
  const introCardList = useMemo(() => introCards(levelId), [levelId]);
  // 'first': shown before the countdown, once per level. 'rewatch': opened from the pause menu.
  const [intro, setIntro] = useState<'first' | 'rewatch' | null>(() =>
    introCardList.length > 0 && !hasSeenIntro(levelId) ? 'first' : null,
  );

  // Hold the countdown while the first intro is open. A layout effect runs before the render
  // loop's first frame, so not a single countdown millisecond slips through.
  useLayoutEffect(() => {
    if (intro === 'first') host.paused = true;
  }, [host, intro]);

  const closeIntro = () => {
    if (intro === 'first') {
      markIntroSeen(levelId);
      host.paused = false;
    }
    // A rewatch returns to the pause menu, which is still open underneath.
    setIntro(null);
  };

  useEffect(() => {
    const hud = useHud.getState();
    hud.reset();
    setSoundOn(sound);
    playMusic('play');
    host.onTick = (state: GameState, events: GameEvent[]) => {
      hud.sync(state, host.level, host.countdownMs);
      const synced = useHud.getState();
      setMusicRush(synced.rush);
      countdownFeedback(synced.countdown);
      for (const e of events) {
        eventFeedback(e);
        if (e.type === 'served') hud.addPop(`+${e.points}${e.multiplier > 1 ? ` x${e.multiplier}` : ''}${e.perfect ? ' ✨' : ''}`);
        if (e.type === 'ticketExpired') hud.addPop('😞');
        if (e.type === 'levelEnd' && !saved.current) {
          saved.current = true;
          const before = loadProgress().levels[levelId]?.best ?? 0;
          recordResult(levelId, e.score, e.stars);
          setResult({
            score: e.score,
            stars: starsFor(host.level, e.score),
            gap: gapToNextStar(host.level, e.score),
            best: e.score > before,
          });
        }
      }
    };
    hud.sync(host.state, host.level, host.countdownMs);
    return () => {
      host.onTick = () => {};
    };
  }, [host, levelId, sound]);

  const setPaused = (value: boolean) => {
    host.paused = value;
    duckMusic(value);
    setLoopsMuted(value);
    useHud.getState().setPaused(value);
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <GameScene host={host} />
      <Hud onPause={() => setPaused(true)} />

      {paused && !finished && !intro && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/65 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-4">
            <MenuButton primary onClick={() => setPaused(false)}>▶ Resume</MenuButton>
            <MenuButton onClick={onRetry}>↻ Restart</MenuButton>
            {introCardList.length > 0 && (
              <MenuButton label="How to play" onClick={() => setIntro('rewatch')}>
                ?
              </MenuButton>
            )}
            <MenuButton
              onClick={() => {
                const next = !sound;
                setSound(next);
                setSoundOn(next);
                saveSoundSetting(next);
              }}
            >
              {sound ? '🔊 Sound on' : '🔇 Sound off'}
            </MenuButton>
            <MenuButton onClick={onExit}>⌂ Home</MenuButton>
          </div>
        </div>
      )}

      {intro && (
        <IntroModal
          cards={introCardList}
          onClose={closeIntro}
          closeLabel={intro === 'first' ? 'Start level' : 'Done'}
          // U+FE0E asks for the text glyph, not the blue emoji tile some phones draw.
          closeIcon={intro === 'first' ? '▶︎' : '✓︎'}
        />
      )}

      {result && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/70 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 px-6 text-center">
            <div className="text-6xl tracking-widest" aria-label={`${result.stars} of 3 stars`}>
              {[0, 1, 2].map((i) => (
                <span key={i} className={i < result.stars ? 'text-amber-300' : 'text-white/25'}>★</span>
              ))}
            </div>
            <div className="text-5xl font-black tabular-nums">{result.score}</div>
            {result.best && <div className="text-lg font-bold text-amber-300">New best!</div>}
            {result.gap !== null && <div className="text-lg text-white/80">{result.gap} to ★{result.stars + 1}</div>}
            <div className="mt-4 flex gap-3">
              <MenuButton primary onClick={onRetry}>↻ Again</MenuButton>
              <MenuButton onClick={onExit}>⌂</MenuButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Play screen: owns the retry counter so each attempt gets a clean host.
 * @param props.levelId - level to play
 * @param props.onExit - back to home
 */
export function PlayScreen({ levelId, onExit }: { levelId: string; onExit: () => void }) {
  const [run, setRun] = useState(0);
  // Leaving play silences the level: its music and any grill or fryer loops still running.
  useEffect(
    () => () => {
      stopMusic();
      stopAllLoops();
    },
    [],
  );
  return <PlayRun key={run} levelId={levelId} onRetry={() => setRun((r) => r + 1)} onExit={onExit} />;
}
