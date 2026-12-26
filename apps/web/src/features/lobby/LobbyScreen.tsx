import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { CHEF_COLORS, LEVEL_ORDER, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@loco/shared';
import type { ChefColor, ErrorCode, RoomView } from '@loco/shared';
import { CoopClient } from '../../api-client/coopClient';
import { Button, Card, Icon, IconButton, Pill, Toast } from '../../components';
import { RemoteHost } from '../play/remoteHost';

/** Each chef color also gets its own shape, so players never tell chefs apart by color alone. */
const CHEF_LOOK: Record<ChefColor, { face: string; shape: string; name: string }> = {
  red: { face: 'var(--color-chef-red)', shape: '●', name: 'Red' },
  blue: { face: 'var(--color-chef-blue)', shape: '■', name: 'Blue' },
  green: { face: 'var(--color-chef-green)', shape: '▲', name: 'Green' },
  yellow: { face: 'var(--color-chef-yellow)', shape: '◆', name: 'Yellow' },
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
 * A chef color swatch with its shape: a chunky enamel disc in the chef's colour. The selected one
 * wears a paper ring, so selection is a shape change and not only a colour change.
 * @param props.color - chef color
 * @param props.selected - highlight it
 * @param props.disabled - someone else has it
 * @param props.onPick - choose it
 */
function Swatch({ color, selected, disabled, onPick }: { color: ChefColor; selected: boolean; disabled: boolean; onPick: () => void }) {
  const look = CHEF_LOOK[color];
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      aria-label={look.name}
      aria-pressed={selected}
      className={`toy grid size-14 place-items-center rounded-full text-2xl ${selected ? 'ring-[5px] ring-paper ring-offset-[3px] ring-offset-night' : ''}`}
      style={{ '--face': look.face, '--edge': 'rgb(0 0 0 / 0.3)', '--label': 'var(--color-ink)', '--depth': '5px' } as CSSProperties}
    >
      {look.shape}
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
  const [code, setCode] = useState(codeFromLink);
  const [levelId, setLevelId] = useState(LEVEL_ORDER[0] ?? '1');
  const [error, setError] = useState<ErrorCode | null>(null);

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
    <div
      className="flex h-full flex-col items-center gap-6 overflow-y-auto bg-night px-4"
      style={{ paddingTop: 'max(16px, env(safe-area-inset-top))', paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
    >
      <div className="flex min-h-14 w-full items-center justify-between">
        <IconButton
          icon="back"
          aria-label="Back"
          diameter={52}
          onClick={() => {
            client?.leave();
            onExit();
          }}
        />
        {!connected && (
          <Pill tone="alert" label="Connecting" className="animate-throb">
            <Icon name="alert" className="size-5" />
            <span>Connecting…</span>
          </Pill>
        )}
      </div>

      {/* Centre the controls in the spare height so tall phones are not left with a dead lower half. */}
      <div className="flex w-full flex-1 flex-col items-center justify-center gap-6 pb-10">
      {!room ? (
        <>
          <div className="flex gap-3.5" role="group" aria-label="Chef color">
            {CHEF_COLORS.map((c) => (
              <Swatch key={c} color={c} selected={c === color} disabled={false} onPick={() => setColor(c)} />
            ))}
          </div>
          <Button tone="primary" size="xl" icon="plus" block className="max-w-xs" disabled={!connected} onClick={() => client?.create(color)}>
            Create
          </Button>
          <div className="flex w-full max-w-xs items-center gap-3">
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
              style={{ userSelect: 'text', WebkitUserSelect: 'text' }}
              className="min-h-16 w-0 flex-1 rounded-toy border-[3px] border-ink bg-paper text-center text-[2rem] uppercase tracking-[0.3em] text-ink shadow-[inset_0_4px_0_0_var(--color-paper-shade)] placeholder:text-ink-soft/40"
            />
            <IconButton
              icon="next"
              tone="truck"
              diameter={64}
              disabled={!connected || code.length !== ROOM_CODE_LENGTH}
              onClick={() => client?.join(code, color)}
              aria-label="Join"
            />
          </div>
        </>
      ) : (
        <>
          {/* The room code on a paper ticket; tapping it shares the link. */}
          <button type="button" onClick={() => void share()} aria-label={`Room ${room.code}, share`} className="flex flex-col items-center gap-2 active:scale-95">
            <Card tone="paper" className="px-6 py-3">
              <span className="ink-stroke-sm block text-[4.25rem] leading-none tracking-[0.18em] text-primary">{room.code}</span>
            </Card>
            <Pill tone="night">
              <Icon name="share" className="size-5" />
            </Pill>
          </button>

          <ul className="grid w-full max-w-xs grid-cols-2 gap-3" aria-label="Players">
            {Array.from({ length: 4 }, (_, i) => {
              const p = room.players[i];
              if (!p) return <li key={i} className="h-20 rounded-toy border-[3px] border-dashed border-paper/25" aria-label="Empty seat" />;
              const look = CHEF_LOOK[p.color];
              return (
                <li
                  key={i}
                  aria-label={`${look.name}${p.seat === room.hostSeat ? ', host' : ''}${p.ready ? ', ready' : ''}${p.connected ? '' : ', away'}`}
                  className={`relative flex h-20 items-center justify-center rounded-toy border-[3px] border-ink text-4xl text-ink shadow-[0_5px_0_0_var(--color-ink)] ${p.connected ? '' : 'opacity-40'} ${p.seat === seat ? 'ring-[5px] ring-paper ring-offset-[3px] ring-offset-night' : ''}`}
                  style={{ background: look.face }}
                >
                  {look.shape}
                  {p.seat === room.hostSeat && <Icon name="crown" className="absolute left-2 top-1.5 size-6 text-ink" />}
                  {p.ready && <Icon name="check" className="absolute bottom-1.5 right-2 size-6 text-ink" />}
                </li>
              );
            })}
          </ul>

          <div className="flex gap-3.5" role="group" aria-label="Chef color">
            {CHEF_COLORS.map((c) => (
              <Swatch key={c} color={c} selected={me?.color === c} disabled={taken.has(c)} onPick={() => client?.color(c)} />
            ))}
          </div>

          {isHost ? (
            <>
              <div className="flex gap-2.5" role="group" aria-label="Level">
                {LEVEL_ORDER.map((id) => (
                  <Button
                    key={id}
                    tone={id === levelId ? 'primary' : 'secondary'}
                    onClick={() => setLevelId(id)}
                    aria-pressed={id === levelId}
                    aria-label={`Level ${id}`}
                    className="!min-h-12 !w-12 !px-0"
                  >
                    {id}
                  </Button>
                ))}
              </div>
              <IconButton icon="play" tone="primary" diameter={104} disabled={!othersReady} onClick={() => client?.start(levelId)} aria-label="Start" />
            </>
          ) : (
            <Button
              tone={me?.ready ? 'good' : 'secondary'}
              size="lg"
              icon={me?.ready ? 'check' : undefined}
              block
              className="max-w-xs"
              onClick={() => client?.ready(!me?.ready)}
              aria-pressed={me?.ready ?? false}
            >
              {me?.ready ? 'Ready' : 'Ready?'}
            </Button>
          )}
        </>
      )}
      </div>

      {error && <Toast tone="alert">{ERROR_TEXT[error]}</Toast>}
    </div>
  );
}
