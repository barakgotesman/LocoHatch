import { useEffect } from 'react';
import { Icon, Pill, Toast } from '../../components';
import { PARTY_ERROR_TEXT } from './partyService';
import { usePartyStore } from './partyStore';
import type { PartyNotice } from './partyStore';

/** One short line per thing that can happen to a party without the player doing it (spec text budget). */
const NOTICE_TEXT: Record<PartyNotice, string> = {
  closed: 'Party closed',
  gone: 'Party ended',
  youAreHost: 'You host now',
};

/** How long a notice stays up. */
const NOTICE_MS = 2_800;

/**
 * App-wide party messages that must reach the player wherever they are: the host closed the
 * party, it timed out, or the host role moved to them; plus a "rejoining" pill while the phone
 * is getting its seat back (the party screen shows its own). Also a one-line error toast on
 * screens that have none of their own (the map).
 * @param props.onPartyScreen - true on the party screen, which already shows rejoining and errors
 */
export function PartyNotices({ onPartyScreen }: { onPartyScreen: boolean }) {
  const notice = usePartyStore((s) => s.notice);
  const rejoining = usePartyStore((s) => s.rejoining);
  const error = usePartyStore((s) => s.error);

  // A notice is told once, then cleared so it does not come back on the next visit.
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => usePartyStore.setState({ notice: null }), NOTICE_MS);
    return () => clearTimeout(id);
  }, [notice]);

  const line = notice ? (
    <Toast>{NOTICE_TEXT[notice]}</Toast>
  ) : !onPartyScreen && error ? (
    <Toast tone="red">{PARTY_ERROR_TEXT[error]}</Toast>
  ) : null;

  return (
    <>
      {rejoining && !onPartyScreen && (
        <div className="pointer-events-none absolute inset-x-0 z-30 flex justify-center" style={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}>
          <Pill tone="red" label="Rejoining">
            <Icon name="alert" className="size-5" />
            <span>Rejoining…</span>
          </Pill>
        </div>
      )}
      {line && (
        <div className="pointer-events-none absolute inset-x-0 z-30 flex justify-center" style={{ top: 'calc(env(safe-area-inset-top) + 76px)' }} aria-live="polite">
          {line}
        </div>
      )}
    </>
  );
}
