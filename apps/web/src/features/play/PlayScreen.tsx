import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gapToNextStar, introCards, starsFor } from '@loco/shared';
import type { GameEvent, GameState, SeatLook } from '@loco/shared';
import { animateEvents } from '../../rendering/animations/director';
import { GameScene } from '../../rendering/Scene';
import {
  countdownFeedback,
  duckMusic,
  eventFeedback,
  playMusic,
  setLoopsMuted,
  setMusicRush,
  setMasterVolume,
  stopAllLoops,
  stopMusic,
} from '../../services/feedback';
import { loadLook, loadProgress, recordResult } from '../../storage/progress';
import { IntroModal } from '../tutorial/IntroModal';

/** Dev-only sample party for `?awards=preview`. */
const PREVIEW_LOOKS: SeatLook[] = [
  { color: 'red', skin: 'classic', hat: 'white' },
  { color: 'blue', skin: 'pirate', hat: 'red' },
  { color: 'green', skin: 'viking', hat: 'yellow' },
  { color: 'yellow', skin: 'robot', hat: 'blue' },
];

// Opened rarely, from the pause menu, so it is its own chunk.
const SettingsScreen = lazy(async () => ({ default: (await import('../settings/SettingsScreen')).SettingsScreen }));
const HowToPlayScreen = lazy(async () => ({ default: (await import('../guide/HowToPlayScreen')).HowToPlayScreen }));

import { Button, Card, Modal } from '../../components';
import { Hud } from './hud/Hud';
import { LocalHost } from './host';
import type { GameHost } from '../../rendering/host';
import { PauseMenu } from './PauseMenu';
import { ResultsScreen } from './ResultsScreen';
import { ResultsPostcard } from '../postcard/PostcardEntry';
import type { ResultData } from './ResultsScreen';
import { parseAwards } from './parseAwards';
import { useHud } from '../../rendering/hudStore';

/**
 * What a co-op run needs from the party beyond the host object: whether this phone is the party
 * host (only the host pauses), and how to tell the server about pause and the closed intro.
 */
export interface CoopControls {
  isHost: boolean;
  /** Ask the server to pause (true) or resume (false) the shared game. Host only. */
  setPaused: (paused: boolean) => void;
  /** This phone closed the level intro. */
  introDone: () => void;
  /** Show or clear this player's AFK bubble for everyone (a lesson is open mid-match). */
  setAfk: (afk: boolean) => void;
}

/** How long the truck lean icon stays after the turn itself. Presentation only. */
const TURN_CUE_HOLD_MS = 1200;

/**
 * One attempt at a level. Remounted (via `key`) for every retry so nothing leaks between runs.
 * @param props.levelId - level to play
 * @param props.coopHost - a server-run game (co-op); omitted for solo
 * @param props.onRetry - start a fresh attempt
 * @param props.onExit - leave after the results
 * @param props.onLeave - leave from the pause menu mid-game (co-op: also leaves the party); defaults to onExit
 * @param props.coop - co-op party controls (pause, intro); omitted for solo
 */
function PlayRun({
  levelId,
  coopHost,
  coop,
  onRetry,
  onExit,
  onLeave,
}: {
  levelId: string;
  coopHost?: GameHost;
  coop?: CoopControls;
  onRetry: () => void;
  onExit: () => void;
  onLeave?: () => void;
}) {
  // The seed makes the order list repeatable in tests; solo play just picks a random one.
  const host = useMemo<GameHost>(() => coopHost ?? new LocalHost(levelId, Math.floor(Math.random() * 2 ** 31), loadLook()), [levelId, coopHost]);
  const paused = useHud((s) => s.paused);
  const finished = useHud((s) => s.finished);
  const [result, setResult] = useState<ResultData | null>(null);
  // Dev preview only (see the effect below): four different chefs for the sample awards.
  const [previewLooks, setPreviewLooks] = useState<SeatLook[] | null>(null);
  // The full guide, opened over the pause menu. The run stays paused underneath.
  const [guide, setGuide] = useState(false);
  // Settings, opened over the pause menu the same way. Only this phone's screen is covered: in co-op the shared game is not paused or left.
  const [settingsOpen, setSettingsOpen] = useState(false);
  const saved = useRef(false);
  const introCardList = useMemo(() => introCards(levelId), [levelId]);
  // 'first': shown before the countdown on every solo attempt of a level that has lessons. 'rewatch': opened from the pause menu.
  // Co-op shows it too: the server holds the countdown until every player has closed it (game:start `hold`).
  const [intro, setIntro] = useState<'first' | 'rewatch' | null>(() => (introCardList.length > 0 ? 'first' : null));
  // The host paused the shared game (server-side); every phone shows it.
  const [serverPaused, setServerPaused] = useState(() => host.serverPaused === true);
  useEffect(() => {
    setServerPaused(host.serverPaused === true);
    host.onServerPause = setServerPaused;
    return () => {
      host.onServerPause = undefined;
    };
  }, [host]);

  // Hold the countdown while the first intro is open. A layout effect runs before the render
  // loop's first frame, so not a single countdown millisecond slips through.
  useLayoutEffect(() => {
    if (intro === 'first') host.paused = true;
  }, [host, intro]);

  // After closing the first intro in co-op, wait here until the server has everyone (game:go).
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    host.onGo = () => setWaiting(false);
    return () => {
      host.onGo = undefined;
    };
  }, [host]);

  // A lesson reopened mid-match never pauses or holds anyone: the others just see an AFK bubble over this chef.
  const reading = intro === 'rewatch';
  useEffect(() => {
    if (!coop || !reading) return;
    coop.setAfk(true);
    return () => coop.setAfk(false);
  }, [coop, reading]);

  const closeIntro = () => {
    if (intro === 'first') {
      host.paused = false;
      coop?.introDone();
      if (host.holding) setWaiting(true);
    }
    // A rewatch returns to the pause menu, which is still open underneath.
    setIntro(null);
  };

  useEffect(() => {
    const hud = useHud.getState();
    hud.reset();
    setMasterVolume(loadProgress().settings.master);
    playMusic('play');
    host.onTick = (state: GameState, events: GameEvent[]) => {
      hud.sync(state, host.level, host.countdownMs);
      const synced = useHud.getState();
      setMusicRush(synced.rush);
      countdownFeedback(synced.countdown);
      animateEvents(host, events);
      for (const e of events) {
        eventFeedback(e);
        if (e.type === 'served') hud.addPop({ kind: 'served', ticketId: e.ticketId, points: e.points, multiplier: e.multiplier, perfect: e.perfect > 0 });
        if (e.type === 'waveIncoming') hud.pulseWave();
        if (e.type === 'turnIncoming') hud.setTruckLean(e.dir);
        // The lean icon stays a moment after the turn so a late glance still explains the slide.
        if (e.type === 'truckTurned') setTimeout(() => useHud.getState().setTruckLean(null), TURN_CUE_HOLD_MS);
        if (e.type === 'ticketExpired') hud.addPop({ kind: 'lost', ticketId: e.ticketId });
        if (e.type === 'levelEnd' && !saved.current) {
          saved.current = true;
          const before = loadProgress().levels[levelId]?.best ?? 0;
          recordResult(levelId, e.score, e.stars);
          setResult({
            score: e.score,
            stars: starsFor(host.level, e.score),
            gap: gapToNextStar(host.level, e.score),
            best: e.score > before,
            awards: parseAwards(e),
          });
        }
      }
    };
    hud.sync(host.state, host.level, host.countdownMs);
    return () => {
      host.onTick = () => {};
    };
  }, [host, levelId]);

  // Dev only: `?awards=preview` opens the results with sample awards, so the strip can be checked
  // without playing a co-op round. `import.meta.env.DEV` is false in production builds, so this is
  // dropped from them.
  useEffect(() => {
    if (!import.meta.env.DEV || new URLSearchParams(window.location.search).get('awards') !== 'preview') return;
    setPreviewLooks(PREVIEW_LOOKS);
    setResult({
      score: 640,
      stars: 2,
      gap: 120,
      best: false,
      awards: [
        { id: 'fastChopper', seat: 0 },
        { id: 'bestPass', seat: 1 },
        { id: 'goldenTouch', seat: 2 },
        { id: 'hatchHero', seat: 3 },
      ],
    });
  }, []);

  const setPaused = (value: boolean) => {
    host.paused = value;
    duckMusic(value);
    setLoopsMuted(value);
    useHud.getState().setPaused(value);
    // In a party only the host's pause is shared; a guest's menu stays on their own phone.
    if (coop?.isHost) coop.setPaused(value);
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <GameScene host={host} />
      <Hud onPause={() => setPaused(true)} />

      {(paused || (serverPaused && coop?.isHost)) && !finished && !intro && !guide && !settingsOpen && (
        <PauseMenu
          hasHowTo={introCardList.length > 0}
          onResume={() => setPaused(false)}
          onRestart={onRetry}
          onHowTo={() => setIntro('rewatch')}
          onGuide={() => setGuide(true)}
          onSettings={() => setSettingsOpen(true)}
          onHome={onLeave ?? onExit}
        />
      )}

      {waiting && !intro && (
        // Closed the intro; the match starts when every friend has. Icon plus words, not colour alone.
        <Modal label="Waiting for friends" placement="center">
          <Card className="flex flex-col items-center gap-3 px-6 py-6">
            <div className="animate-pulse text-4xl" aria-hidden>
              ...
            </div>
            <div className="text-lg font-bold text-navy">Waiting for friends</div>
          </Card>
        </Modal>
      )}

      {serverPaused && !coop?.isHost && !finished && !intro && (
        // Guests: the host has the pause control. Nothing to tap but a way out of the party.
        <Modal label="Paused" placement="center">
          <Card className="flex flex-col items-center gap-4 px-6 py-6">
            <div className="text-xl font-bold text-navy">Paused</div>
            <Button tone="navy" size="lg" icon="home" onClick={onLeave ?? onExit}>
              Leave
            </Button>
          </Card>
        </Modal>
      )}

      {settingsOpen && (
        <div className="absolute inset-0 z-40">
          <Suspense fallback={null}>
            {/* Terms and Privacy are separate app screens, not reachable mid-game, so their links are left out. */}
            <SettingsScreen onBack={() => setSettingsOpen(false)} onHowTo={() => setGuide(true)} />
          </Suspense>
        </div>
      )}

      {guide && (
        <div className="absolute inset-0 z-50">
          <Suspense fallback={null}>
            <HowToPlayScreen onBack={() => setGuide(false)} />
          </Suspense>
        </div>
      )}

      {intro && (
        <IntroModal
          cards={introCardList}
          onClose={closeIntro}
          closeLabel={intro === 'first' ? 'Start level' : 'Done'}
          closeIcon={intro === 'first' ? 'play' : 'check'}
        />
      )}

      {result && <ResultsScreen result={result} looks={previewLooks ?? host.looks} onAgain={onRetry} onMap={onExit} />}
      {/* Postcard entry: its own block, separate from the results card. */}
      {result && <ResultsPostcard source={{ levelId, stars: result.stars, score: result.score, looks: host.looks, chefCount: host.state.chefs.length }} />}
    </div>
  );
}

/**
 * Play screen: owns the retry counter so each attempt gets a clean host.
 * @param props.levelId - level to play
 * @param props.coopHost - a server-run game (co-op); omitted for solo
 * @param props.coop - co-op party controls (pause, intro); omitted for solo
 * @param props.onExit - leave after the results
 * @param props.onLeave - leave from the pause menu mid-game; defaults to onExit
 */
export function PlayScreen({ levelId, coopHost, coop, onExit, onLeave }: { levelId: string; coopHost?: GameHost; coop?: CoopControls; onExit: () => void; onLeave?: () => void }) {
  const [run, setRun] = useState(0);
  // Leaving play silences the level: its music and any grill or fryer loops still running.
  useEffect(
    () => () => {
      stopMusic();
      stopAllLoops();
    },
    [],
  );
  // In co-op, "again" means back to the party: the host picks the next level and everyone starts it together.
  return <PlayRun key={run} levelId={levelId} coopHost={coopHost} coop={coop} onRetry={coopHost ? onExit : () => setRun((r) => r + 1)} onExit={onExit} onLeave={onLeave} />;
}
