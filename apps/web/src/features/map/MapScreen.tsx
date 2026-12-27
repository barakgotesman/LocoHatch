import { useEffect, useMemo, useState } from 'react';
import { LEVEL_ORDER } from '@loco/shared';
import { loadProgress } from '../../storage/progress';
import { IconButton } from '../../components';
import { StartCard } from './StartCard';
import type { StartParty } from './StartCard';
import { browseLevel } from '../party/partyService';
import { selectIsHost, usePartyStore } from '../party/partyStore';
import { playMusic, tapFeedback, unlockAudio } from '../../services/feedback';
import { MapScene } from './MapScene';
import { currentLevel, levelNumber, unlockedLevels } from './mapLayout';

/** What the map screen needs from the app shell. */
export interface MapScreenProps {
  /** Start the chosen level. */
  onStart: (levelId: string) => void;
  /** Back to the title screen. */
  onHome: () => void;
  /** Level just unlocked by the last run: its clouds blow away, then the truck drives to it. */
  revealLevelId?: string | null;
}

/**
 * The road-trip map: pick an open level by tapping its pad, the truck drives there, and a card
 * with the level's stars and a big start button slides up.
 * @param props - see MapScreenProps
 */
export function MapScreen({ onStart, onHome, revealLevelId: revealProp = null }: MapScreenProps) {
  // Dev only: ?reveal=level-id previews the cloud reveal without having to earn the unlock.
  const revealLevelId = revealProp ?? (import.meta.env.DEV && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('reveal') : null);
  const progress = useMemo(loadProgress, []);
  const open = useMemo(() => unlockedLevels(progress), [progress]);
  const [revealing, setRevealing] = useState(() => revealLevelId !== null && open.has(revealLevelId));
  const [selected, setSelected] = useState(() => {
    if (revealLevelId !== null && open.has(revealLevelId)) {
      // Start on the level before the reveal, so the truck can drive into the cleared sky.
      return LEVEL_ORDER[LEVEL_ORDER.indexOf(revealLevelId) - 1] ?? revealLevelId;
    }
    return currentLevel(progress, open);
  });
  const [arrived, setArrived] = useState<string | null>(null);

  // With a party open: the host starts for everyone, a guest only looks. The server enforces it too.
  const hasParty = usePartyStore((s) => s.room !== null);
  const isHost = usePartyStore(selectIsHost);
  const partySize = usePartyStore((s) => s.room?.players.length ?? 0);
  const party: StartParty | undefined = !hasParty ? undefined : isHost ? { role: 'host', size: partySize } : { role: 'guest' };
  const hosting = hasParty && isHost;

  // The host's highlighted level is shown live on the guests' waiting screen; cleared on leaving the map.
  useEffect(() => {
    if (hosting && !revealing) browseLevel(selected);
  }, [hosting, revealing, selected]);
  useEffect(() => () => browseLevel(null), []);

  // The menu loop carries on from Home, and comes back here after a level.
  useEffect(() => {
    playMusic('menu');
  }, []);

  const select = (levelId: string): void => {
    if (!open.has(levelId) || revealing) return;
    tapFeedback();
    setSelected(levelId);
  };

  const finishReveal = (): void => {
    setRevealing(false);
    if (revealLevelId) setSelected(revealLevelId);
  };

  const showCard = !revealing && arrived === selected;
  const stars = progress.levels[selected]?.stars ?? 0;

  return (
    <div className="relative h-full w-full">
      <MapScene
        progress={progress}
        open={open}
        selected={selected}
        onSelect={select}
        onArrive={setArrived}
        revealLevelId={revealing ? revealLevelId : null}
        onRevealDone={finishReveal}
      />

      <div className="absolute left-3" style={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <IconButton icon="home" tone="navy" aria-label="Home" diameter={56} onClick={onHome} />
      </div>

      {/* Screen readers and E2E tests pick levels here; sighted players tap the pads. */}
      <ul className="sr-only">
        {LEVEL_ORDER.filter((id) => open.has(id)).map((id) => (
          <li key={id}>
            <button type="button" aria-label={`Level ${levelNumber(id)}`} onClick={() => select(id)} />
          </li>
        ))}
      </ul>

      {showCard && (
        <StartCard
          key={selected}
          level={levelNumber(selected)}
          stars={stars}
          party={party}
          onStart={() => {
            // Audio may only start from a user gesture on mobile.
            unlockAudio();
            onStart(selected);
          }}
        />
      )}
    </div>
  );
}
