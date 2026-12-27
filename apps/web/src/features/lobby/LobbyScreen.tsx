import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { CHEF_COLORS, LEVEL_ORDER, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@loco/shared';
import type { ChefColor, ChefLook, ErrorCode, RoomView } from '@loco/shared';
import { CoopClient } from '../../api-client/coopClient';
import { Button, Icon, IconButton, Pill, Toast, useMotion } from '../../components';
import type { IconName } from '../../components';
import { loadLook, saveLook } from '../../storage/progress';
import { RemoteHost } from '../play/remoteHost';
import { SeatLineup, SkinModal } from '../skins/SkinPicker';

/** Each chef color also gets its own shape, so players never tell chefs apart by color alone. */
const CHEF_LOOK: Record<ChefColor, { face: string; icon: IconName; name: string }> = {
  red: { face: 'var(--color-chef-red)', icon: 'chefCircle', name: 'Red' },
  blue: { face: 'var(--color-chef-blue)', icon: 'chefSquare', name: 'Blue' },
  green: { face: 'var(--color-chef-green)', icon: 'chefTriangle', name: 'Green' },
  yellow: { face: 'var(--color-chef-yellow)', icon: 'chefDiamond', name: 'Yellow' },
};

/** The few words the lobby is allowed (spec text budget): one short line per error. */
const ERROR_TEXT: Record<ErrorCode, string> = {
  invalid: 'Check the code',
  rateLimited: 'Slow down',
  roomNotFound: 'Room not found',
  roomFull: 'Room is full',
  colorTaken: 'Color taken',
  notHost: 'Only the host can start',
  notReady: 'Waiting for ready',
  notInRoom: 'Not in a room',
  alreadyPlaying: 'Game in progress',
  unknownLevel: 'Unknown level',
};

/**
 * Read a room code from the share link (?room=ABCD).
 * @returns the code, or an empty string
 */
function codeFromLink(): string {
  const raw = new URLSearchParams(window.location.search).get('room') ?? '';
  return cleanCode(raw);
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
 * A chef color swatch with its shape: an arched tile in the chef's colour. The selected one lifts
 * and gets a bar under it, so selection is a shape change and not only a colour change.
 * @param props.color - chef color
 * @param props.selected - highlight it
 * @param props.disabled - someone else has it
 * @param props.onPick - choose it
 */
function Swatch({ color, selected, disabled, onPick }: { color: ChefColor; selected: boolean; disabled: boolean; onPick: () => void }) {
  const look = CHEF_LOOK[color];
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={onPick}
        disabled={disabled}
        aria-label={look.name}
        aria-pressed={selected}
        className={`press grid h-16 w-14 place-items-center rounded-t-full rounded-b-[6px] text-navy-deep transition-[translate] disabled:opacity-25 ${selected ? '-translate-y-1.5' : ''}`}
        style={{ background: look.face }}
      >
        <Icon name={look.icon} className="size-7" />
      </button>
      <span className={`h-1.5 w-10 ${selected ? 'bg-navy' : ''}`} aria-hidden />
    </div>
  );
}

/**
 * The room code on enamel street plates, one per letter; tapping them shares the link.
 * @param props.code - the room code
 * @param props.onShare - share or copy the link
 */
function RoomCode({ code, onShare }: { code: string; onShare: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useMotion(ref, (gsap) => {
    gsap.from('[data-tile]', { rotationX: -100, transformOrigin: '50% 0', opacity: 0, duration: 0.5, ease: 'back.out(1.8)', stagger: 0.09 });
  });
  return (
    <button ref={ref} type="button" onClick={onShare} aria-label={`Room ${code}, share`} className="press flex flex-col items-center gap-3">
      <span className="flex gap-2" aria-hidden>
        {[...code].map((letter, i) => (
          <span key={i} data-tile className="enamel grid h-[88px] w-16 place-items-center text-[3.5rem] font-black leading-none">
            {letter}
          </span>
        ))}
      </span>
      <Pill tone="coral">
        <Icon name="share" className="size-5" />
      </Pill>
    </button>
  );
}

/**
 * Co-op lobby: create or join a room by code, pick a chef color, ready up, and (host) start.
 * Shows server state only; every decision (seats, colors, who may start) is made by the server.
 * @param props.onStart - called with a connected remote host once the server starts the game
 * @param props.onExit - back out of co-op
 */
export function LobbyScreen({ onStart, onExit }: { onStart: (host: RemoteHost) => void; onExit: () => void }) {
  const [client, setClient] = useState<CoopClient | null>(null);
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomView | null>(null);
  const [seat, setSeat] = useState<number | null>(null);
  const [color, setColor] = useState<ChefColor>('red');
  // The chef skin and hat colour live on this device; in a room the server's copy is what everyone sees.
  const [look, setLook] = useState<ChefLook>(loadLook);
  const [wardrobe, setWardrobe] = useState(false);
  const [code, setCode] = useState(codeFromLink);
  const [levelId, setLevelId] = useState(LEVEL_ORDER[0] ?? '1');
  const [error, setError] = useState<ErrorCode | null>(null);
  const root = useRef<HTMLDivElement>(null);

  // Replays when the screen swaps between "find a room" and "in a room".
  useMotion(
    root,
    (gsap) => {
      gsap.from('[data-rise]', { y: 36, opacity: 0, duration: 0.45, ease: 'back.out(1.4)', stagger: 0.07 });
    },
    [room === null],
  );

  useEffect(() => {
    // Created inside the effect so React's dev double-mount gets a fresh connection each time.
    const client = new CoopClient();
    setClient(client);
    let handedOff = false;
    // Kept outside React state: game:start can arrive right after room:joined, before a re-render.
    let latestSeat = -1;
    const offs = [
      client.onConnection(setConnected),
      client.on('room:state', (r) => setRoom(r)),
      client.on('room:joined', (j) => {
        latestSeat = j.seat;
        setSeat(j.seat);
        setError(null);
      }),
      client.on('error', ({ code: c }) => setError(c)),
      client.on('game:start', (start) => {
        // The play screen takes over the connection from here.
        handedOff = true;
        onStart(new RemoteHost(client, latestSeat, start));
      }),
    ];
    return () => {
      for (const off of offs) off();
      if (!handedOff) client.close();
    };
  }, [onStart]);

  const me = room?.players.find((p) => p.seat === seat);
  const isHost = room !== null && seat === room.hostSeat;
  const othersReady = room?.players.every((p) => p.seat === seat || p.ready) ?? false;
  const taken = new Set(room?.players.filter((p) => p.seat !== seat).map((p) => p.color));

  const changeLook = (next: ChefLook): void => {
    setLook(next);
    saveLook(next);
    client?.skin(next);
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

  return (
    <div className="relative h-full">
    <div ref={root} className="flex h-full flex-col items-center overflow-y-auto bg-stucco text-navy" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
      {/* Header: a sea-blue band with the awning hanging off it. */}
      <header className="w-full shrink-0">
        <div className="flex w-full items-center justify-between bg-sea px-4 pb-2" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
          <IconButton
            icon="back"
            tone="navy"
            aria-label="Back"
            diameter={52}
            onClick={() => {
              client?.leave();
              onExit();
            }}
          />
          {!connected && (
            <Pill tone="red" label="Connecting">
              <Icon name="alert" className="size-5" />
              <span>Connecting…</span>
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
                <Swatch key={c} color={c} selected={c === color} disabled={false} onPick={() => setColor(c)} />
              ))}
            </div>
            <div data-rise className="flex w-full max-w-xs items-center gap-3">
              <div className="min-w-0 flex-1">
                <Button tone="primary" size="xl" icon="plus" block disabled={!connected} onClick={() => client?.create(color, look)}>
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
                aria-label="Room code"
                placeholder="ABCD"
                // 16px+ text so iOS Safari does not zoom the page on focus. Selection is re-enabled
                // here because the app-wide user-select:none would stop typing on iOS.
                style={{ userSelect: 'text', WebkitUserSelect: 'text' } as CSSProperties}
                className="min-h-16 w-0 flex-1 border-b-4 border-navy bg-stucco-shade text-center text-[2.25rem] font-black uppercase tracking-[0.3em] placeholder:text-navy/30"
              />
              <IconButton icon="next" tone="sea" diameter={64} disabled={!connected || code.length !== ROOM_CODE_LENGTH} onClick={() => client?.join(code, color, look)} aria-label="Join" />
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
                {Array.from({ length: 4 }, (_, i) => {
                  const p = room.players[i];
                  if (!p) return <li key={i} className="h-32 rounded-t-full rounded-b-[6px] border-2 border-dashed border-navy/30" aria-label="Empty seat" />;
                  const look = CHEF_LOOK[p.color];
                  return (
                    <li
                      key={i}
                      aria-label={`${look.name}${p.seat === room.hostSeat ? ', host' : ''}${p.ready ? ', ready' : ''}${p.connected ? '' : ', away'}`}
                      className={`flex h-32 flex-col ${p.connected ? '' : 'opacity-40'}`}
                    >
                      <div
                        className={`relative h-24 rounded-t-full rounded-b-[6px] text-navy-deep ${p.seat === seat ? 'outline-4 outline-offset-2 outline-navy' : ''}`}
                        style={{ background: look.face }}
                      >
                        {p.seat === room.hostSeat && <Icon name="crown" className="absolute top-2 left-1/2 size-5 -translate-x-1/2" />}
                      </div>
                      <div className="flex h-8 items-center justify-center gap-1 text-navy">
                        <Icon name={look.icon} className="size-5" />
                        {p.ready && <Icon name="check" className="size-6" />}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <SeatLineup looks={Array.from({ length: 4 }, (_, i) => room.players[i] ?? null)} />
            </div>

            <div data-rise className="flex gap-3.5" role="group" aria-label="Chef color">
              {CHEF_COLORS.map((c) => (
                <Swatch key={c} color={c} selected={me?.color === c} disabled={taken.has(c)} onPick={() => client?.color(c)} />
              ))}
            </div>

            {isHost ? (
              <>
                <div data-rise className="flex gap-2.5" role="group" aria-label="Level">
                  {LEVEL_ORDER.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setLevelId(id)}
                      aria-pressed={id === levelId}
                      aria-label={`Level ${id}`}
                      className={`press grid size-13 place-items-center text-stat font-black ${id === levelId ? 'enamel' : 'rounded-[10px] bg-stucco-shade'}`}
                    >
                      {id}
                    </button>
                  ))}
                </div>
                <div data-rise className="flex items-center gap-5">
                  <IconButton icon="chefHat" tone="navy" diameter={64} aria-label="Chef" onClick={() => setWardrobe(true)} />
                  <IconButton icon="play" tone="primary" diameter={96} disabled={!othersReady} onClick={() => client?.start(levelId)} aria-label="Start" />
                </div>
              </>
            ) : (
              <div data-rise className="flex w-full max-w-xs items-center gap-3">
                <div className="min-w-0 flex-1">
                  <Button tone={me?.ready ? 'sea' : 'primary'} size="xl" icon={me?.ready ? 'check' : undefined} block onClick={() => client?.ready(!me?.ready)} aria-pressed={me?.ready ?? false}>
                    {me?.ready ? 'Ready' : 'Ready?'}
                  </Button>
                </div>
                <IconButton icon="chefHat" tone="navy" diameter={64} aria-label="Chef" onClick={() => setWardrobe(true)} />
              </div>
            )}
          </>
        )}
      </div>

      {error && <Toast tone="red">{ERROR_TEXT[error]}</Toast>}
    </div>
      {wardrobe && <SkinModal look={me ? { skin: me.skin, hat: me.hat } : look} seat={me?.color ?? color} onChange={changeLook} onClose={() => setWardrobe(false)} />}
    </div>
  );
}
