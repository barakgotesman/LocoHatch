import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { CHEF_COLORS, MAX_PLAYERS, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@loco/shared';
import type { ChefColor, ChefLook } from '@loco/shared';
import { Button, Icon, IconButton, Pill, Toast, useMotion } from '../../components';
import { loadLook, saveLook } from '../../storage/progress';
import { levelNumber } from '../map/unlocks';
import { SeatLineup, SkinModal } from '../skins/SkinPicker';
import { CHEF_LOOK, CloseGlyph, LeaveGlyph, RoomCode, Swatch, WaitingDots } from './partyParts';
import { PARTY_ERROR_TEXT, closeParty, createParty, joinParty, leaveParty, openConnection, releaseIfIdle, setColor, setLook, setReady } from './partyService';
import { selectIsHost, usePartyStore } from './partyStore';

/** How long a "tap again to confirm" button waits before it relaxes. */
const CONFIRM_MS = 3_000;

/**
 * Read a room code from the share link (?room=ABCD).
 * @returns the code, or an empty string
 */
function codeFromLink(): string {
  return cleanCode(new URLSearchParams(window.location.search).get('room') ?? '');
}

/**
 * Keep only valid room-code letters, upper-cased, at most 4.
 * @param raw - typed or pasted text
 * @returns the cleaned code
 */
function cleanCode(raw: string): string {
  return [...raw.toUpperCase()].filter((c) => ROOM_CODE_ALPHABET.includes(c)).join('').slice(0, ROOM_CODE_LENGTH);
}

/**
 * A button that needs a second tap to go through, so a stray tap cannot close the party.
 * @param props.label - word on the button
 * @param props.armedLabel - word once armed
 * @param props.glyph - icon shown before the word
 * @param props.onConfirm - runs on the second tap
 */
function ConfirmButton({ label, armedLabel, glyph, onConfirm }: { label: string; armedLabel: string; glyph: 'leave' | 'close'; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), CONFIRM_MS);
    return () => clearTimeout(id);
  }, [armed]);
  return (
    <Button
      tone={armed ? 'primary' : 'secondary'}
      aria-label={armed ? armedLabel : label}
      onClick={() => (armed ? onConfirm() : setArmed(true))}
    >
      {glyph === 'leave' ? <LeaveGlyph className="mr-2 inline size-5 align-[-3px]" /> : <CloseGlyph className="mr-2 inline size-5 align-[-3px]" />}
      {armed ? armedLabel : label}
    </Button>
  );
}

/**
 * Together: the party. With no party it offers Create and Join; with one it shows the room code,
 * the seats (each player's chef), colour and chef changes, and leave. The host gets Play (go and
 * pick a level on the map); guests wait, can tick ready (optional) and see the level the host is
 * looking at. It shows server state only and never owns the connection: leaving this screen keeps
 * the party open.
 * @param props.onPlay - go to the map: the host picks the level there, a guest watches the truck and suggests levels
 * @param props.onExit - back to Home (the party stays)
 */
export function PartyScreen({ onPlay, onExit }: { onPlay: () => void; onExit: () => void }) {
  const room = usePartyStore((s) => s.room);
  const seat = usePartyStore((s) => s.seat);
  const connected = usePartyStore((s) => s.connected);
  const rejoining = usePartyStore((s) => s.rejoining);
  const busy = usePartyStore((s) => s.busy);
  const error = usePartyStore((s) => s.error);
  const isHost = usePartyStore(selectIsHost);
  const [color, setPickColor] = useState<ChefColor>('red');
  // The chef skin and hat colour live on this device; in a party the server's copy is what everyone sees.
  const [look, setOwnLook] = useState<ChefLook>(loadLook);
  const [wardrobe, setWardrobe] = useState(false);
  const [code, setCode] = useState(codeFromLink);
  const root = useRef<HTMLDivElement>(null);

  // Replays when the screen swaps between "find a party" and "in a party".
  useMotion(
    root,
    (gsap) => {
      gsap.from('[data-rise]', { y: 36, opacity: 0, duration: 0.45, ease: 'back.out(1.4)', stagger: 0.07 });
    },
    [room === null],
  );

  useEffect(() => {
    // The socket opens only now, and closes again if the player leaves without creating or joining.
    void openConnection();
    return releaseIfIdle;
  }, []);

  const me = room?.players.find((p) => p.seat === seat);
  const taken = new Set(room?.players.filter((p) => p.seat !== seat).map((p) => p.color));
  const playing = room?.phase === 'playing';
  const full = (room?.players.length ?? 0) >= MAX_PLAYERS;

  const changeLook = (next: ChefLook): void => {
    setOwnLook(next);
    saveLook(next);
    if (room) setLook(next);
  };

  const share = async (): Promise<void> => {
    if (!room) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    try {
      if (navigator.share) await navigator.share({ url });
      else await navigator.clipboard.writeText(url);
    } catch {
      // The share sheet was dismissed or the clipboard is blocked; the code is on screen anyway.
    }
  };

  const offline = !connected || rejoining;

  return (
    <div className="relative h-full">
      <div ref={root} className="flex h-full flex-col items-center overflow-y-auto bg-stucco text-navy" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
        {/* Header: a sea-blue band with the awning hanging off it. */}
        <header className="w-full shrink-0">
          <div className="flex w-full items-center justify-between bg-sea px-4 pb-2" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
            <IconButton icon="back" tone="navy" aria-label="Back" diameter={52} onClick={onExit} />
            {offline && (room !== null || !connected) && (
              <Pill tone="red" label={room ? 'Rejoining' : 'Connecting'}>
                <Icon name="alert" className="size-5" />
                <span>{room ? 'Rejoining…' : 'Connecting…'}</span>
              </Pill>
            )}
            <Icon name="together" className="size-11 text-stucco" />
          </div>
          <div className="awning [--stripe:var(--color-sea)]" aria-hidden />
        </header>

        {/* Centre the controls in the spare height so tall phones are not left with a dead lower half. */}
        <div className="flex w-full flex-1 flex-col items-center justify-center gap-6 px-4 py-4">
          {!room ? (
            <>
              <div data-rise className="flex gap-3.5" role="group" aria-label="Chef color">
                {CHEF_COLORS.map((c) => (
                  <Swatch key={c} color={c} selected={c === color} disabled={false} onPick={() => setPickColor(c)} />
                ))}
              </div>
              <div data-rise className="flex w-full max-w-xs items-center gap-3">
                <div className="min-w-0 flex-1">
                  <Button tone="primary" size="xl" icon="plus" block disabled={!connected || busy} onClick={() => void createParty(color, look)}>
                    Create
                  </Button>
                </div>
                <IconButton icon="chefHat" tone="navy" diameter={64} aria-label="Chef" onClick={() => setWardrobe(true)} />
              </div>
              <div data-rise className="waves w-full max-w-xs text-sea" aria-hidden />
              <div data-rise className="flex w-full max-w-xs items-center gap-3">
                <input
                  value={code}
                  onChange={(e) => setCode(cleanCode(e.target.value))}
                  inputMode="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  aria-label="Party code"
                  placeholder="ABCD"
                  // 16px+ text so iOS Safari does not zoom the page on focus. Selection is re-enabled
                  // here because the app-wide user-select:none would stop typing on iOS.
                  style={{ userSelect: 'text', WebkitUserSelect: 'text' } as CSSProperties}
                  className="min-h-16 w-0 flex-1 border-b-4 border-navy bg-stucco-shade text-center text-[2.25rem] font-black uppercase tracking-[0.3em] placeholder:text-navy/30"
                />
                <IconButton
                  icon="next"
                  tone="sea"
                  diameter={64}
                  disabled={!connected || busy || code.length !== ROOM_CODE_LENGTH}
                  onClick={() => void joinParty(code, color, look)}
                  aria-label="Join"
                />
              </div>
            </>
          ) : (
            <>
              <div data-rise>
                <RoomCode code={room.code} onShare={() => void share()} />
              </div>

              {/* Four windows of the truck, one per seat. One shared 3D canvas draws the four chefs over them. */}
              <div data-rise className="relative w-full max-w-xs">
                <ul className="grid w-full grid-cols-4 gap-2" aria-label="Players">
                  {Array.from({ length: MAX_PLAYERS }, (_, i) => {
                    const p = room.players[i];
                    if (!p) return <li key={i} className="h-32 rounded-t-full rounded-b-[6px] border-2 border-dashed border-navy/30" aria-label="Empty seat" />;
                    const chef = CHEF_LOOK[p.color];
                    return (
                      <li
                        key={i}
                        aria-label={`${chef.name}${p.seat === room.hostSeat ? ', host' : ''}${p.seat === seat ? ', you' : ''}${p.ready ? ', ready' : ''}${p.connected ? '' : ', away'}`}
                        className={`flex h-32 flex-col ${p.connected ? '' : 'opacity-40'}`}
                      >
                        <div
                          className={`relative h-24 rounded-t-full rounded-b-[6px] text-navy-deep ${p.seat === seat ? 'outline-4 outline-offset-2 outline-navy' : ''}`}
                          style={{ background: chef.face }}
                        >
                          {p.seat === room.hostSeat && <Icon name="crown" className="absolute top-2 left-1/2 size-5 -translate-x-1/2" />}
                        </div>
                        <div className="flex h-8 items-center justify-center gap-1 text-navy">
                          <Icon name={chef.icon} className="size-5" />
                          {p.ready && <Icon name="check" className="size-6" />}
                          {!p.connected && <Icon name="alert" className="size-5" />}
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <SeatLineup looks={Array.from({ length: MAX_PLAYERS }, (_, i) => room.players[i] ?? null)} />
              </div>

              <div data-rise className="flex gap-3.5" role="group" aria-label="Chef color">
                {CHEF_COLORS.map((c) => (
                  <Swatch key={c} color={c} selected={me?.color === c} disabled={taken.has(c) || playing === true} onPick={() => setColor(c)} />
                ))}
              </div>

              {playing ? (
                <div data-rise className="flex items-center gap-3 text-label font-black uppercase tracking-wide" role="status">
                  <Icon name="hourglass" className="size-8" />
                  <span>Game in progress</span>
                </div>
              ) : isHost ? (
                <div data-rise className="flex items-center gap-5">
                  <IconButton icon="chefHat" tone="navy" diameter={64} aria-label="Chef" onClick={() => setWardrobe(true)} />
                  {/* The host picks the level on the map; the whole party then starts it together. */}
                  <IconButton icon="play" tone="primary" diameter={96} onClick={onPlay} aria-label="Pick a level" />
                </div>
              ) : (
                <div data-rise className="flex w-full max-w-xs flex-col items-center gap-4">
                  <Waiting level={room.browsing ?? null} />
                  <div className="flex w-full items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <Button tone={me?.ready ? 'sea' : 'secondary'} size="lg" icon={me?.ready ? 'check' : undefined} block onClick={() => setReady(!me?.ready)} aria-pressed={me?.ready ?? false}>
                        {me?.ready ? 'Ready' : 'Ready?'}
                      </Button>
                    </div>
                    <IconButton icon="chefHat" tone="navy" diameter={64} aria-label="Chef" onClick={() => setWardrobe(true)} />
                    {/* The guest sees the host's truck on the map and can suggest levels by tapping them. */}
                    <IconButton icon="map" tone="sea" diameter={64} aria-label="Map" onClick={onPlay} />
                  </div>
                </div>
              )}

              <div data-rise className="flex items-center gap-3">
                <ConfirmButton label="Leave" armedLabel="Sure?" glyph="leave" onConfirm={leaveParty} />
                {isHost && <ConfirmButton label="Close" armedLabel="Close for all?" glyph="close" onConfirm={closeParty} />}
              </div>
              {full && !playing && <span className="sr-only">Party is full</span>}
            </>
          )}
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center pb-[max(16px,env(safe-area-inset-bottom))]" aria-live="polite">
          {error ? <Toast tone="red">{PARTY_ERROR_TEXT[error]}</Toast> : null}
        </div>
      </div>
      {wardrobe && <SkinModal look={me ? { skin: me.skin, hat: me.hat } : look} seat={me?.color ?? color} onChange={changeLook} onClose={() => setWardrobe(false)} />}
    </div>
  );
}

/**
 * What a guest sees while the host chooses: a bobbing hourglass with dots, and, once the host
 * highlights a level on the map, that level's house plate as a live preview. There is nothing to
 * choose here: the host decides.
 * @param props.level - the level the host is looking at, or null
 */
function Waiting({ level }: { level: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(
    ref,
    (gsap) => {
      gsap.to('[data-glass]', { rotation: 180, duration: 0.8, ease: 'power2.inOut', repeat: -1, repeatDelay: 1.4 });
    },
    [],
    { late: true },
  );
  return (
    <div ref={ref} className="flex items-center gap-4" role="status" aria-label={level ? `Waiting for the host. Level ${levelNumber(level)}` : 'Waiting for the host'}>
      <span data-glass className="inline-block">
        <Icon name="hourglass" className="size-12" />
      </span>
      <WaitingDots className="text-sea" />
      {level && (
        <div key={level} className="enamel grid size-16 place-items-center text-[2.5rem] font-black leading-none" aria-hidden>
          {levelNumber(level)}
        </div>
      )}
    </div>
  );
}
