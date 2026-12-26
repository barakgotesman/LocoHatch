import { useEffect, useState } from 'react';
import { CHEF_COLORS, LEVEL_ORDER, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@loco/shared';
import type { ChefColor, ErrorCode, RoomView } from '@loco/shared';
import { CoopClient } from '../../api-client/coopClient';
import { RemoteHost } from '../play/remoteHost';

/** Each chef color also gets its own shape, so players never tell chefs apart by color alone. */
const CHEF_LOOK: Record<ChefColor, { bg: string; shape: string; name: string }> = {
  red: { bg: 'bg-rose-500', shape: '●', name: 'Red' },
  blue: { bg: 'bg-sky-500', shape: '■', name: 'Blue' },
  green: { bg: 'bg-emerald-500', shape: '▲', name: 'Green' },
  yellow: { bg: 'bg-amber-400', shape: '◆', name: 'Yellow' },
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
 * A chef color swatch with its shape.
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
      className={`grid h-14 w-14 place-items-center rounded-full text-2xl text-white shadow active:scale-95 disabled:opacity-30 ${look.bg} ${selected ? 'ring-4 ring-white' : ''}`}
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
      className="flex h-full flex-col items-center gap-6 overflow-y-auto px-4"
      style={{ paddingTop: 'max(16px, env(safe-area-inset-top))', paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
    >
      <div className="flex w-full items-center justify-between">
        <button
          type="button"
          aria-label="Back"
          onClick={() => {
            client?.leave();
            onExit();
          }}
          className="grid h-12 w-12 place-items-center rounded-full bg-white/15 text-2xl active:scale-95"
        >
          ←
        </button>
        {!connected && (
          <div role="status" className="animate-pulse rounded-full bg-rose-600 px-3 py-1 text-sm font-bold motion-reduce:animate-none">
            Connecting…
          </div>
        )}
      </div>

      {!room ? (
        <>
          <div className="flex gap-3" role="group" aria-label="Chef color">
            {CHEF_COLORS.map((c) => (
              <Swatch key={c} color={c} selected={c === color} disabled={false} onPick={() => setColor(c)} />
            ))}
          </div>
          <button
            type="button"
            disabled={!connected}
            onClick={() => client?.create(color)}
            className="min-h-16 w-full max-w-xs rounded-2xl bg-amber-400 text-2xl font-black text-slate-900 shadow-xl active:scale-95 disabled:opacity-40"
          >
            + Create
          </button>
          <div className="flex w-full max-w-xs gap-2">
            <input
              value={code}
              onChange={(e) => setCode(cleanCode(e.target.value))}
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              aria-label="Room code"
              placeholder="ABCD"
              // 16px+ text so iOS Safari does not zoom the page on focus.
              className="min-h-16 w-0 flex-1 rounded-2xl bg-white/10 text-center text-3xl font-black tracking-[0.3em] uppercase placeholder:text-white/25"
            />
            <button
              type="button"
              disabled={!connected || code.length !== ROOM_CODE_LENGTH}
              onClick={() => client?.join(code, color)}
              aria-label="Join"
              className="min-h-16 min-w-16 rounded-2xl bg-white/20 text-2xl font-black active:scale-95 disabled:opacity-40"
            >
              →
            </button>
          </div>
        </>
      ) : (
        <>
          <button type="button" onClick={() => void share()} aria-label={`Room ${room.code}, share`} className="flex flex-col items-center active:scale-95">
            <span className="text-6xl font-black tracking-[0.25em] text-amber-300">{room.code}</span>
            <span className="mt-1 rounded-full bg-white/15 px-3 py-1 text-sm">⤴ Share</span>
          </button>

          <ul className="grid w-full max-w-xs grid-cols-2 gap-3" aria-label="Players">
            {Array.from({ length: 4 }, (_, i) => {
              const p = room.players[i];
              if (!p) return <li key={i} className="h-20 rounded-2xl border-2 border-dashed border-white/15" aria-label="Empty seat" />;
              const look = CHEF_LOOK[p.color];
              return (
                <li
                  key={i}
                  aria-label={`${look.name}${p.seat === room.hostSeat ? ', host' : ''}${p.ready ? ', ready' : ''}${p.connected ? '' : ', away'}`}
                  className={`relative flex h-20 items-center justify-center rounded-2xl text-4xl text-white ${look.bg} ${p.connected ? '' : 'opacity-40'} ${p.seat === seat ? 'ring-4 ring-white' : ''}`}
                >
                  {look.shape}
                  {p.seat === room.hostSeat && <span className="absolute left-2 top-1 text-lg" aria-hidden>👑</span>}
                  {p.ready && <span className="absolute bottom-1 right-2 text-xl" aria-hidden>✓</span>}
                </li>
              );
            })}
          </ul>

          <div className="flex gap-3" role="group" aria-label="Chef color">
            {CHEF_COLORS.map((c) => (
              <Swatch key={c} color={c} selected={me?.color === c} disabled={taken.has(c)} onPick={() => client?.color(c)} />
            ))}
          </div>

          {isHost ? (
            <>
              <div className="flex gap-2" role="group" aria-label="Level">
                {LEVEL_ORDER.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLevelId(id)}
                    aria-pressed={id === levelId}
                    aria-label={`Level ${id}`}
                    className={`h-12 w-12 rounded-xl text-xl font-black active:scale-95 ${id === levelId ? 'bg-amber-400 text-slate-900' : 'bg-white/15'}`}
                  >
                    {id}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={!othersReady}
                onClick={() => client?.start(levelId)}
                aria-label="Start"
                className="grid h-24 w-24 place-items-center rounded-full bg-amber-400 text-5xl text-slate-900 shadow-xl active:scale-95 disabled:opacity-40"
              >
                ▶
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => client?.ready(!me?.ready)}
              aria-pressed={me?.ready ?? false}
              className={`min-h-16 w-full max-w-xs rounded-2xl text-2xl font-black active:scale-95 ${me?.ready ? 'bg-emerald-500 text-white' : 'bg-white/20'}`}
            >
              {me?.ready ? '✓ Ready' : 'Ready?'}
            </button>
          )}
        </>
      )}

      {error && (
        <div role="alert" className="rounded-full bg-rose-600 px-4 py-2 text-lg font-bold">
          {ERROR_TEXT[error]}
        </div>
      )}
    </div>
  );
}
