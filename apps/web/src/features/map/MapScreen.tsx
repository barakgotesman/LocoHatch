import { useEffect, useMemo, useRef, useState } from 'react';
import { LEVEL_ORDER } from '@loco/shared';
import type { SeatLook } from '@loco/shared';
import { loadProgress } from '../../storage/progress';
import { Icon, IconButton, Pill } from '../../components';
import { StartCard } from './StartCard';
import { PostcardOverlay } from '../postcard/PostcardEntry';
import type { StartParty } from './StartCard';
import { browseLevel, driveTruck, suggestLevel } from '../party/partyService';
import { selectIsHost, usePartyStore } from '../party/partyStore';
import { haptic, playMusic, tapFeedback, unlockAudio } from '../../services/feedback';
import { MapScene } from './MapScene';
import type { PadSuggestion } from './mapActors';
import { currentLevel, levelNumber, unlockedLevels } from './mapLayout';
import { padOf } from './roadPath';
import type { MapTarget } from './roadPath';

/** What the map screen needs from the app shell. */
export interface MapScreenProps {
  /** Start the chosen level. */
  onStart: (levelId: string) => void;
  /** Back to the title screen. */
  onHome: () => void;
  /** Level just unlocked by the last run: its clouds blow away, then the truck drives to it. */
  revealLevelId?: string | null;
}

/** Buzz pattern for a tap on a locked pad: two short pulses (iOS has no vibration; the shake carries it). */
const DENIED_BUZZ = [12, 50, 12];

/**
 * The target that parks the truck on a level's pad.
 * @param levelId - level id
 * @returns the target
 */
function padTarget(levelId: string): MapTarget {
  return { at: Math.max(0, LEVEL_ORDER.indexOf(levelId)), levelId };
}

/**
 * The road-trip map: tap an open pad or any spot of the road and the truck drives there; at a pad
 * a card with the level's stars, best score and a big start button slides up. In a party the
 * host's truck is everyone's truck: the host drives and every phone sees it move; a guest cannot
 * drive, and tapping a pad suggests that level to the host instead.
 * @param props - see MapScreenProps
 */
export function MapScreen({ onStart, onHome, revealLevelId: revealProp = null }: MapScreenProps) {
  // Dev only: ?reveal=level-id previews the cloud reveal without having to earn the unlock.
  const revealLevelId = revealProp ?? (import.meta.env.DEV && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('reveal') : null);
  const progress = useMemo(loadProgress, []);
  const open = useMemo(() => unlockedLevels(progress), [progress]);
  // Total stars across the campaign: shown here on the road map, where progress is read.
  const totalStars = LEVEL_ORDER.reduce((n, id) => n + (progress.levels[id]?.stars ?? 0), 0);
  const maxStars = LEVEL_ORDER.length * 3;
  const [revealing, setRevealing] = useState(() => revealLevelId !== null && open.has(revealLevelId));

  // Party state: with a party open the server's truck is the truth for guests, and the host's own
  // truck is what every guest follows. The server enforces all of it too.
  const hasParty = usePartyStore((s) => s.room !== null);
  const isHost = usePartyStore(selectIsHost);
  const partySize = usePartyStore((s) => s.room?.players.length ?? 0);
  const roomTruck = usePartyStore((s) => s.room?.truck ?? null);
  const roomSuggestions = usePartyStore((s) => s.room?.suggestions);
  const players = usePartyStore((s) => s.room?.players);
  const guest = hasParty && !isHost;
  const hosting = hasParty && isHost;

  /**
   * Where to park first: the level before a reveal (so the truck can drive into the cleared sky),
   * where the party's truck already is when this phone can use it, else the current level.
   */
  const startTarget = (): MapTarget => {
    if (revealLevelId !== null && open.has(revealLevelId)) return padTarget(LEVEL_ORDER[LEVEL_ORDER.indexOf(revealLevelId) - 1] ?? revealLevelId);
    if (roomTruck && (roomTruck.levelId === null || open.has(roomTruck.levelId))) return roomTruck;
    return padTarget(currentLevel(progress, open));
  };
  const [local, setLocal] = useState<MapTarget>(startTarget);
  // A guest follows the host's truck; until the host has driven, it sits on the first pad.
  const target: MapTarget = guest ? (roomTruck ?? padTarget(LEVEL_ORDER[0]!)) : local;

  // The truck's position reached on this screen, and whether the card was closed by hand.
  const [arrivedAt, setArrivedAt] = useState<number | null>(null);
  const [closedAt, setClosedAt] = useState<number | null>(null);

  // Told to guests: the host's truck position and the level it is parked at.
  useEffect(() => {
    if (!hosting || revealing) return;
    driveTruck(local);
    browseLevel(padOf(local));
  }, [hosting, revealing, local]);
  useEffect(() => () => browseLevel(null), []);

  // A guest promoted to host takes over the truck where it stands; the new guest follows it.
  const wasHosting = useRef(hosting);
  useEffect(() => {
    if (hosting && !wasHosting.current) setLocal(startTarget());
    wasHosting.current = hosting;
    // Only the role change matters; startTarget reads the latest room truck at that moment.
  }, [hosting]);

  // The menu loop carries on from Home, and comes back here after a level.
  useEffect(() => {
    playMusic('menu');
  }, []);

  const go = (next: MapTarget): void => {
    if (revealing || guest) return;
    tapFeedback();
    // Tapping where the truck already is brings its card back.
    if (next.at === local.at) setClosedAt(null);
    setLocal(next);
  };

  const suggest = (levelId: string): void => {
    if (!guest || revealing) return;
    tapFeedback();
    const mine = roomSuggestions?.find((s) => s.levelId === levelId && s.seat === usePartyStore.getState().seat);
    // Tapping the same pad again takes the suggestion back.
    suggestLevel(mine ? null : levelId);
  };

  const finishReveal = (): void => {
    setRevealing(false);
    if (revealLevelId) setLocal(padTarget(revealLevelId));
  };

  // Pins over pads: only for levels open on this phone, in the colours of the chefs that asked.
  const pins = useMemo<PadSuggestion[]>(
    () =>
      (roomSuggestions ?? []).flatMap((s) => {
        const color = players?.find((p) => p.seat === s.seat)?.color;
        return color && open.has(s.levelId) ? [{ levelId: s.levelId, color }] : [];
      }),
    [roomSuggestions, players, open],
  );

  const parked = padOf(target);
  const showCard = !revealing && parked !== null && arrivedAt === target.at && closedAt !== target.at;
  const stats = parked ? progress.levels[parked] : undefined;
  const startParty: StartParty | undefined = !hasParty ? undefined : isHost ? { role: 'host', size: partySize } : { role: 'guest' };
  const suggestedBy = parked ? pins.filter((p) => p.levelId === parked).map((p) => p.color) : [];

  // Postcard: the chefs are the whole party when there is one, else this phone's saved look.
  const [postcard, setPostcard] = useState(false);
  const postcardLooks = useMemo<SeatLook[]>(
    () => (players && players.length > 0 ? players.map((p) => ({ color: p.color, skin: p.skin, hat: p.hat })) : [{ color: 'red', ...progress.look }]),
    [players, progress.look],
  );

  return (
    <div className="relative h-full w-full">
      <MapScene
        progress={progress}
        open={open}
        target={target}
        mode={guest ? 'suggest' : 'drive'}
        onGo={go}
        onSuggest={suggest}
        onDenied={() => haptic(DENIED_BUZZ)}
        suggestions={pins}
        onArrive={(at) => {
          setArrivedAt(at);
          setClosedAt(null);
        }}
        revealLevelId={revealing ? revealLevelId : null}
        onRevealDone={finishReveal}
      />

      <div className="absolute left-3" style={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <IconButton icon="home" tone="navy" aria-label="Home" diameter={56} onClick={onHome} />
      </div>

      <div className="absolute right-3 flex h-14 items-center" style={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <Pill label={`${totalStars} of ${maxStars} stars`}>
          <Icon name="star" className="size-6 text-gold" />
          <span>
            {totalStars}
            <span className="opacity-60"> / {maxStars}</span>
          </span>
        </Pill>
      </div>

      {/* Screen readers and E2E tests pick levels here; sighted players tap the pads. */}
      <ul className="sr-only">
        {LEVEL_ORDER.filter((id) => open.has(id)).map((id) => (
          <li key={id}>
            <button type="button" aria-label={`Level ${levelNumber(id)}`} onClick={() => (guest ? suggest(id) : go(padTarget(id)))} />
          </li>
        ))}
      </ul>

      {showCard && parked && (
        <StartCard
          key={parked}
          level={levelNumber(parked)}
          stars={stats?.stars ?? 0}
          best={stats?.best ?? 0}
          party={startParty}
          suggestedBy={hosting ? suggestedBy : undefined}
          onClose={() => setClosedAt(target.at)}
          onPostcard={stats && stats.stars > 0 ? () => setPostcard(true) : undefined}
          onStart={() => {
            // Audio may only start from a user gesture on mobile.
            unlockAudio();
            onStart(parked);
          }}
        />
      )}

      {postcard && parked && stats && (
        <PostcardOverlay
          source={{ levelId: parked, stars: stats.stars, score: stats.best, looks: postcardLooks, chefCount: postcardLooks.length }}
          onClose={() => setPostcard(false)}
        />
      )}
    </div>
  );
}
