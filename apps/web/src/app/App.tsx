import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { CHEF_SKINS, LEVEL_ORDER } from '@loco/shared';
import type { SeatLook } from '@loco/shared';
import { PostcardOverlay } from '../features/postcard/PostcardEntry';
import type { PostcardSource } from '../features/postcard/PostcardEntry';
import type { RemoteHost } from '../features/play/remoteHost';
import { PartyBubble } from '../features/party/PartyBubble';
import { PartyNotices } from '../features/party/PartyNotices';
import { introDone, leaveParty, makeRemoteHost, setAfk, setGamePaused, setGameStartHandler, startLevel } from '../features/party/partyService';
import type { GameStart } from '../features/party/partyService';
import { selectIsHost, usePartyStore } from '../features/party/partyStore';
import { HomeScreen } from '../features/home/HomeScreen';
import { newlyUnlocked, unlockedLevels } from '../features/map/unlocks';
import { loadMotion } from '../components';
import { applySettings } from '../services/applySettings';
import { initCloudSync } from '../services/cloud/cloudSync';
import { loadProgress } from '../storage/progress';
import { ScreenWipe } from './ScreenWipe';
import type { WipeHandle } from './ScreenWipe';

// Apply the saved settings (sound, volumes, vibration, motion, quality) before any screen asks for music.
applySettings(loadProgress().settings);
// A device that was signed in before picks its sync back up (the SDK loads only then).
initCloudSync();

/**
 * The map and the play screen both pull in Three.js, by far the biggest part of the app.
 * Loading them on demand keeps the first screen small (spec: playable in about 3 s on 4G).
 */
const loadPlay = () => import('../features/play/PlayScreen');
const loadMap = () => import('../features/map/MapScreen');
const loadSettings = () => import('../features/settings/SettingsScreen');
const loadGuide = () => import('../features/guide/HowToPlayScreen');
const loadLegal = () => import('../features/legal/LegalScreen');
const loadParty = () => import('../features/party/PartyScreen');
const SettingsScreen = lazy(async () => ({ default: (await loadSettings()).SettingsScreen }));
const HowToPlayScreen = lazy(async () => ({ default: (await loadGuide()).HowToPlayScreen }));
const LegalScreen = lazy(async () => ({ default: (await loadLegal()).LegalScreen }));
const PartyScreen = lazy(async () => ({ default: (await loadParty()).PartyScreen }));
const PlayScreen = lazy(async () => ({ default: (await loadPlay()).PlayScreen }));
const MapScreen = lazy(async () => ({ default: (await loadMap()).MapScreen }));

/** Shown for the moment between a tap and a 3D chunk arriving. */
function Loading() {
  return (
    <div className="grid h-full place-items-center bg-navy" role="status" aria-label="Loading">
      <div className="size-14 animate-spin rounded-full border-[6px] border-stucco/20 border-t-coral motion-reduce:animate-none" />
    </div>
  );
}

type Screen =
  | { kind: 'home' }
  /** reveal: a level the last run opened; the map blows its clouds away. */
  | { kind: 'map'; reveal: string | null }
  /** openBefore: open levels when the run started, to spot a new unlock afterwards. */
  | { kind: 'play'; levelId: string; openBefore: ReadonlySet<string> }
  | { kind: 'settings' }
  /** from: where Back returns to. The pause menu opens the guide as an overlay instead (PlayScreen). */
  | { kind: 'howto'; from: 'home' | 'settings' }
  | { kind: 'legal'; doc: 'terms' | 'privacy' }
  /** Together: the party (create, join, seats, waiting). The party outlives this screen. */
  | { kind: 'party' }
  /** A co-op level run by the server. `run` tells one game from the next so results never carry over. */
  | { kind: 'coop'; host: RemoteHost; run: number };

/** Counts co-op games started on this phone, to key the play screen. */
let coopRuns = 0;

/** How often and how long a server-started level waits for a screen change already under way. */
const START_RETRY_MS = 100;
const START_RETRIES = 30;

/**
 * First screen. Dev builds accept `?level=N` to open level N straight away, for testing a level
 * without clicking through Home and the map; anything else starts at Home.
 * @returns the starting screen
 */
function initialScreen(): Screen {
  const id = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('level') : null;
  if (id && LEVEL_ORDER.includes(id)) return { kind: 'play', levelId: id, openBefore: unlockedLevels(loadProgress()) };
  return { kind: 'home' };
}

/**
 * Dev-only postcard preview from the URL (`?postcard=1&stars=3&chefs=3`), so the sheet can be
 * checked without playing a level first. Chefs wear different skins to exercise the party case.
 * @returns the source, or null without a `postcard` parameter
 */
function devPostcardSource(): PostcardSource | null {
  const q = new URLSearchParams(window.location.search);
  const levelId = q.get('postcard');
  if (!levelId || !LEVEL_ORDER.includes(levelId)) return null;
  const skins = ['classic', 'pirate', 'robot', 'viking'] as const;
  const colors = ['red', 'blue', 'green', 'yellow'] as const;
  const n = Math.max(1, Math.min(4, Number(q.get('chefs') ?? 1)));
  const looks: SeatLook[] = Array.from({ length: n }, (_, i) => ({ color: colors[i]!, skin: skins[i]!, hat: CHEF_SKINS[skins[i]!].defaultHat }));
  return { levelId, stars: Number(q.get('stars') ?? 3), score: 1234, looks, chefCount: n };
}

/** App shell: Home, then the road-trip map, then a level, then back to the map. */
export function App() {
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const wipe = useRef<WipeHandle>(null);
  const changing = useRef(false);
  const current = useRef(screen);
  current.current = screen;

  /**
   * Change screen behind the wipe: bands sweep in, the screen is swapped while they hold, then
   * they sweep off. A second tap during the change is ignored, so two wipes never overlap.
   * @param next - the screen to show
   */
  const go = (next: Screen): void => {
    if (changing.current) return;
    changing.current = true;
    void (async () => {
      await wipe.current?.cover();
      setScreen(next);
      // After the new screen has had a frame to mount.
      requestAnimationFrame(() => {
        wipe.current?.reveal();
        changing.current = false;
      });
    })();
  };

  // A co-op game stops listening to the server when its screen goes away; the party connection stays.
  useEffect(() => {
    return () => {
      if (screen.kind === 'coop') screen.host.dispose();
    };
  }, [screen]);

  // The host starts a level from the map: every phone in the party goes into it, from any screen.
  useEffect(() => {
    const enter = (start: GameStart, tries = 0): void => {
      const now = current.current;
      // A phone that rejoined the game it is already in gets the same game:start again: ignore it.
      if (now.kind === 'coop' && now.host.seed === start.seed && now.host.level.id === start.levelId) return;
      if (changing.current) {
        if (tries < START_RETRIES) setTimeout(() => enter(start, tries + 1), START_RETRY_MS);
        return;
      }
      const host = makeRemoteHost(start);
      if (host) go({ kind: 'coop', host, run: ++coopRuns });
    };
    setGameStartHandler((start) => enter(start));
    return () => setGameStartHandler(null);
    // `go` only touches refs and setScreen, so it is stable for this purpose.
  }, []);

  // The party vanished under a running game (host closed it, or the server lost it): back Home.
  const hasParty = usePartyStore((s) => s.room !== null);
  const isHost = usePartyStore(selectIsHost);
  useEffect(() => {
    if (!hasParty && screen.kind === 'coop') go({ kind: 'home' });
  }, [hasParty, screen.kind]);

  useEffect(() => {
    // The animation library is not part of the first load; fetch it as soon as the app is up.
    void loadMotion();
    // Warm the 3D chunks once the home screen is up, so the next taps are usually instant.
    const id = setTimeout(() => {
      void loadMap();
      void loadPlay();
    }, 300);
    return () => clearTimeout(id);
  }, []);

  const view = () => {
    switch (screen.kind) {
      case 'home':
        return (
          <HomeScreen
            onPlay={() => go({ kind: 'map', reveal: null })}
            onCoop={() => go({ kind: 'party' })}
            onSettings={() => go({ kind: 'settings' })}
            onHowTo={() => go({ kind: 'howto', from: 'home' })}
          />
        );
      case 'settings':
        return (
          <SettingsScreen
            onBack={() => go({ kind: 'home' })}
            onHowTo={() => go({ kind: 'howto', from: 'settings' })}
            onTerms={() => go({ kind: 'legal', doc: 'terms' })}
            onPrivacy={() => go({ kind: 'legal', doc: 'privacy' })}
          />
        );
      case 'howto':
        return <HowToPlayScreen onBack={() => go(screen.from === 'settings' ? { kind: 'settings' } : { kind: 'home' })} />;
      case 'legal':
        return <LegalScreen doc={screen.doc} onBack={() => go({ kind: 'settings' })} />;
      case 'party':
        return <PartyScreen onPlay={() => go({ kind: 'map', reveal: null })} onExit={() => go({ kind: 'home' })} />;
      case 'coop':
        return (
          <PlayScreen
            key={screen.run}
            levelId={screen.host.level.id}
            coopHost={screen.host}
            coop={{ isHost, setPaused: setGamePaused, introDone, setAfk }}
            // After the results the party carries on: the host picks the next level on the map, guests wait.
            onExit={() => {
              const p = usePartyStore.getState();
              go(!p.room ? { kind: 'home' } : selectIsHost(p) ? { kind: 'map', reveal: null } : { kind: 'party' });
            }}
            // Leaving a running game also leaves the party; its chef stays put until the level ends.
            onLeave={() => {
              leaveParty();
              go({ kind: 'home' });
            }}
          />
        );
      case 'map':
        return (
          <MapScreen
            revealLevelId={screen.reveal}
            onHome={() => go({ kind: 'home' })}
            onStart={(levelId) => {
              const p = usePartyStore.getState();
              // In a party only the host starts, and the server starts it for everyone (game:start brings us in).
              if (p.room) {
                if (selectIsHost(p)) startLevel(levelId);
                return;
              }
              go({ kind: 'play', levelId, openBefore: unlockedLevels(loadProgress()) });
            }}
          />
        );
      case 'play':
        return (
          <PlayScreen
            levelId={screen.levelId}
            onExit={() => go({ kind: 'map', reveal: newlyUnlocked(screen.openBefore, unlockedLevels(loadProgress())) })}
          />
        );
    }
  };

  // Dev only: ?postcard=N&stars=S&chefs=C opens the postcard sheet for stop N over the home screen.
  const devPostcard = import.meta.env.DEV ? devPostcardSource() : null;
  const [devOpen, setDevOpen] = useState(true);

  return (
    <div className="relative h-full overflow-hidden">
      <Suspense fallback={<Loading />}>{view()}</Suspense>
      {devPostcard && devOpen && <PostcardOverlay source={devPostcard} onClose={() => setDevOpen(false)} />}
      {screen.kind === 'home' && <PartyBubble onOpen={() => go({ kind: 'party' })} place={{ bottom: 'calc(max(20px, env(safe-area-inset-bottom)) + 168px)' }} />}
      {screen.kind === 'map' && <PartyBubble onOpen={() => go({ kind: 'party' })} place={{ top: 'calc(env(safe-area-inset-top) + 12px)' }} />}
      <PartyNotices onPartyScreen={screen.kind === 'party'} />
      <ScreenWipe ref={wipe} />
    </div>
  );
}
