import { useRef } from 'react';
import type { CSSProperties } from 'react';
import { MAX_PLAYERS } from '@loco/shared';
import { Icon, useMotion } from '../../components';
import { ChefChip } from './partyParts';
import { selectIsHost, usePartyStore } from './partyStore';

/**
 * The floating party icon: a small pill that bobs gently over Home and the map whenever a party
 * is open. It shows each seat (chef colour and shape, dashed while away), how full the party is,
 * and one state glyph: the host sees a tick once a friend is ready, a guest sees an hourglass
 * while the host chooses. Tapping it opens the Together screen. Hidden with no party.
 * @param props.onOpen - open the Together screen
 * @param props.place - top or bottom offset, so each screen can park it clear of its own controls
 */
export function PartyBubble({ onOpen, place }: { onOpen: () => void; place: { top: string } | { bottom: string } }) {
  const room = usePartyStore((s) => s.room);
  const seat = usePartyStore((s) => s.seat);
  const rejoining = usePartyStore((s) => s.rejoining);
  const isHost = usePartyStore(selectIsHost);
  const ref = useRef<HTMLButtonElement>(null);

  // Bob only while the bubble exists; the wrapper's ref changes with `room === null`.
  useMotion(
    ref,
    (gsap) => {
      gsap.from(ref.current, { scale: 0.4, opacity: 0, duration: 0.5, ease: 'back.out(2)' });
      gsap.to(ref.current, { y: -5, duration: 1.3, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 0.5 });
    },
    [room === null],
    { late: true },
  );

  if (!room) return null;
  const friendsReady = room.players.some((p) => p.seat !== room.hostSeat && p.ready);
  const playing = room.phase === 'playing';
  // One glyph for the state: away > playing > host sees a ready friend > guest waits.
  const state: { icon: 'alert' | 'play' | 'check' | 'hourglass' | 'crown'; label: string } = rejoining
    ? { icon: 'alert', label: 'rejoining' }
    : playing
      ? { icon: 'play', label: 'game in progress' }
      : isHost
        ? friendsReady
          ? { icon: 'check', label: 'friends ready' }
          : { icon: 'crown', label: 'you are the host' }
        : { icon: 'hourglass', label: 'waiting for the host' };

  return (
    <button
      ref={ref}
      type="button"
      onClick={onOpen}
      aria-label={`Party ${room.code}, ${room.players.length} of ${MAX_PLAYERS} players, ${state.label}. Open`}
      className="press tag absolute right-3 z-10 flex min-h-12 items-center gap-2 py-1.5 pl-3 pr-5"
      style={{ ...place, ...({ '--face': 'var(--color-stucco)', '--label': 'var(--color-navy)' } as CSSProperties) }}
    >
      <span className="flex items-center -space-x-1" aria-hidden>
        {room.players.map((p) => (
          <ChefChip key={p.seat} color={p.color} connected={p.connected} size="size-8">
            {p.seat === seat && <span className="absolute -bottom-1 h-1 w-4 rounded-full bg-navy" />}
          </ChefChip>
        ))}
      </span>
      <span className="text-stat font-black tabular" aria-hidden>
        {room.players.length}
        <span className="opacity-60">/{MAX_PLAYERS}</span>
      </span>
      <Icon name={state.icon} className="size-6" />
    </button>
  );
}
