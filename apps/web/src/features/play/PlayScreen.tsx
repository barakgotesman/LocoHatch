import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gapToNextStar, introCards, starsFor } from '@loco/shared';
import type { GameEvent, GameState } from '@loco/shared';
import { animateEvents } from '../../rendering/animations/director';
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
import type { GameHost } from './host';
import { PauseMenu } from './PauseMenu';
import { ResultsScreen } from './ResultsScreen';
import { useHud } from './hudStore';

/**
 * One attempt at a level. Remounted (via `key`) for every retry so nothing leaks between runs.
 * @param props.levelId - level to play
 * @param props.coopHost - a server-run game (co-op); omitted for solo
 * @param props.onRetry - start a fresh attempt
 * @param props.onExit - back to the home screen
 */
function PlayRun({
  levelId,
  coopHost,
  onRetry,
  onExit,
}: {
  levelId: string;
  coopHost?: GameHost;
  onRetry: () => void;
  onExit: () => void;
}) {
  // The seed makes the order list repeatable in tests; solo play just picks a random one.
  const host = useMemo<GameHost>(() => coopHost ?? new LocalHost(levelId, Math.floor(Math.random() * 2 ** 31)), [levelId, coopHost]);
  const paused = useHud((s) => s.paused);
  const finished = useHud((s) => s.finished);
  const [sound, setSound] = useState(() => loadProgress().settings.sound);
  const [result, setResult] = useState<{ score: number; stars: number; gap: number | null; best: boolean } | null>(null);
  const saved = useRef(false);
  const introCardList = useMemo(() => introCards(levelId), [levelId]);
  // 'first': shown before the countdown, once per level. 'rewatch': opened from the pause menu.
  const [intro, setIntro] = useState<'first' | 'rewatch' | null>(() =>
    // Co-op starts on the server's clock, so a local intro would only make this phone late.
    !coopHost && introCardList.length > 0 && !hasSeenIntro(levelId) ? 'first' : null,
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
      animateEvents(host, events);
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
        <PauseMenu
          sound={sound}
          hasHowTo={!coopHost && introCardList.length > 0}
          onResume={() => setPaused(false)}
          onRestart={onRetry}
          onHowTo={() => setIntro('rewatch')}
          onToggleSound={() => {
            const next = !sound;
            setSound(next);
            setSoundOn(next);
            saveSoundSetting(next);
          }}
          onHome={onExit}
        />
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

      {result && <ResultsScreen result={result} onAgain={onRetry} onMap={onExit} />}
    </div>
  );
}

/**
 * Play screen: owns the retry counter so each attempt gets a clean host.
 * @param props.levelId - level to play
 * @param props.coopHost - a server-run game (co-op); omitted for solo
 * @param props.onExit - back to home
 */
export function PlayScreen({ levelId, coopHost, onExit }: { levelId: string; coopHost?: GameHost; onExit: () => void }) {
  const [run, setRun] = useState(0);
  // Leaving play silences the level: its music and any grill or fryer loops still running.
  useEffect(
    () => () => {
      stopMusic();
      stopAllLoops();
    },
    [],
  );
  // In co-op, "again" means back to the lobby: the room starts the next level together.
  return <PlayRun key={run} levelId={levelId} coopHost={coopHost} onRetry={coopHost ? onExit : () => setRun((r) => r + 1)} onExit={onExit} />;
}
