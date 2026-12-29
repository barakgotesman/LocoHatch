import { DEFAULT_LOOK } from '@loco/shared';
import type { ChefColor, ChefLook, ErrorCode, RoomView, ServerMessages } from '@loco/shared';
import type { CoopClient } from '../../api-client/coopClient';
import type { MapTarget } from '../map/roadPath';
import { RemoteHost } from '../play/remoteHost';
import { usePartyStore } from './partyStore';
import type { PartyState } from './partyStore';

/** The slice of CoopClient the party needs, so tests can stand in for the socket. */
export type PartyTransport = Pick<
  CoopClient,
  'on' | 'onConnection' | 'intent' | 'create' | 'join' | 'ready' | 'color' | 'skin' | 'start' | 'browse' | 'drive' | 'suggest' | 'pause' | 'afk' | 'introDone' | 'closeRoom' | 'leave' | 'close'
>;

/** What game:start carries. */
export type GameStart = ServerMessages['game:start'];

/** Called when the server starts a level for the party, from whatever screen the phone is on. */
type GameStartHandler = (start: GameStart) => void;

/** How long a "start" tap is held back, so a double tap cannot start twice. */
const START_LOCK_MS = 2_500;

let client: PartyTransport | null = null;
let loading: Promise<PartyTransport> | null = null;
/** Bumped whenever the connection is released, so a socket still loading at that moment is discarded. */
let epoch = 0;
let onGameStart: GameStartHandler | null = null;
let unsubscribe: (() => void)[] = [];
/** Whether this phone was the host at the last room:state, to spot a promotion. */
let wasHost = false;
let lastBrowse: string | null | undefined;
/** Last truck position sent, so a repeat tap on the same spot is not re-sent. */
let lastDrive: string | undefined;
let startLockedUntil = 0;
let errorTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Merge a change into the party store.
 * @param change - the fields to set
 */
function patch(change: Partial<PartyState>): void {
  usePartyStore.setState(change);
}

/**
 * Register who reacts when a level starts. The app shell sets this once.
 * @param fn - handler, or null to unregister
 */
export function setGameStartHandler(fn: GameStartHandler | null): void {
  onGameStart = fn;
}

/**
 * Get (or lazily create) the one party connection. socket.io-client is imported on demand, so
 * players who never open Together never download it.
 * @returns the connected-or-connecting transport
 */
async function ensureClient(): Promise<PartyTransport> {
  if (client) return client;
  const mine = epoch;
  loading ??= import('../../api-client/coopClient').then(({ CoopClient: Client }) => {
    const fresh = new Client();
    if (mine === epoch) return attach(fresh);
    // Released while the library was loading (a quick visit to Together): do not leave a socket behind.
    fresh.close();
    return Promise.reject(new Error('party connection released'));
  });
  return loading;
}

/**
 * Wire a transport to the store. Exported for tests, which pass a fake.
 * @param transport - the connection to listen to
 * @returns the same transport
 */
export function attach(transport: PartyTransport): PartyTransport {
  detach();
  client = transport;
  unsubscribe = [
    transport.onConnection((up) => {
      patch({ connected: up });
      const s = usePartyStore.getState();
      if (!s.room) return;
      if (!up) return patch({ rejoining: true });
      // Socket.IO gave this phone a new socket after a drop: the token takes the same seat back.
      const me = s.room.players.find((p) => p.seat === s.seat);
      transport.join(s.room.code, me?.color ?? 'red', { skin: me?.skin ?? DEFAULT_LOOK.skin, hat: me?.hat ?? DEFAULT_LOOK.hat });
    }),
    transport.on('room:joined', ({ seat }) => patch({ seat, busy: false, error: null })),
    transport.on('room:state', (room) => {
      const s = usePartyStore.getState();
      const nowHost = s.seat !== null && s.seat === room.hostSeat;
      // Told once when the role moves to this phone, not when joining as host in the first place.
      const promoted = s.room !== null && !wasHost && nowHost;
      wasHost = nowHost;
      patch({ room, rejoining: false, busy: false, ...(promoted ? { notice: 'youAreHost' as const } : {}) });
    }),
    transport.on('room:closed', ({ reason }) => {
      reset(reason === 'host' ? 'closed' : 'gone');
      closeClient();
    }),
    transport.on('error', ({ code }) => {
      const s = usePartyStore.getState();
      // The server no longer knows this party (restart, or expired while away).
      if (s.room && (code === 'roomNotFound' || code === 'notInRoom')) {
        reset('gone');
        closeClient();
        return;
      }
      patch({ error: code, busy: false });
      clearTimeout(errorTimer);
      errorTimer = setTimeout(() => patch({ error: null }), 2_500);
    }),
    transport.on('game:start', (start) => {
      startLockedUntil = 0;
      onGameStart?.(start);
    }),
  ];
  return transport;
}

/** Stop listening to the current transport. */
function detach(): void {
  for (const off of unsubscribe) off();
  unsubscribe = [];
}

/**
 * Clear the party from the store.
 * @param notice - why, if the player should be told
 */
function reset(notice: PartyState['notice'] = null): void {
  wasHost = false;
  lastBrowse = undefined;
  lastDrive = undefined;
  startLockedUntil = 0;
  patch({ room: null, seat: null, rejoining: false, busy: false, notice });
}

/** Close the socket and forget it; the next Together visit opens a fresh one. */
function closeClient(): void {
  epoch++;
  detach();
  client?.close();
  client = null;
  loading = null;
  patch({ connected: false });
}

/**
 * Open the connection so the Together screen can create or join.
 * @returns when the transport exists (it may still be connecting)
 */
export async function openConnection(): Promise<void> {
  try {
    await ensureClient();
  } catch {
    // Released before it finished loading; nothing to do.
  }
}

/** Drop the connection again if the player looked at Together but never made or joined a party. */
export function releaseIfIdle(): void {
  if (!usePartyStore.getState().room) closeClient();
}

/**
 * Create a party and become its host.
 * @param color - chef colour
 * @param look - skin and hat
 */
export async function createParty(color: ChefColor, look: ChefLook): Promise<void> {
  patch({ busy: true, error: null, notice: null });
  try {
    (await ensureClient()).create(color, look);
  } catch {
    patch({ busy: false });
  }
}

/**
 * Join a party by its 4-letter code.
 * @param code - room code
 * @param color - wanted chef colour
 * @param look - skin and hat
 */
export async function joinParty(code: string, color: ChefColor, look: ChefLook): Promise<void> {
  patch({ busy: true, error: null, notice: null });
  try {
    (await ensureClient()).join(code, color, look);
  } catch {
    patch({ busy: false });
  }
}

/** Leave the party (the seat is freed) and drop the connection. */
export function leaveParty(): void {
  client?.leave();
  reset();
  closeClient();
}

/** End the party for everybody (host only; the server checks). */
export function closeParty(): void {
  client?.closeRoom();
  reset();
  closeClient();
}

/** @param ready - optional "I am ready" flag; the host decides when to go regardless */
export function setReady(ready: boolean): void {
  client?.ready(ready);
}

/** @param color - new seat colour */
export function setColor(color: ChefColor): void {
  client?.color(color);
}

/** @param look - new skin and hat, shown to everyone in the party */
export function setLook(look: ChefLook): void {
  client?.skin(look);
}

/**
 * Host: start a level for everyone in the party. Only the server decides whether it happens.
 * @param levelId - the level
 * @returns false when the tap was ignored as a double tap
 */
export function startLevel(levelId: string): boolean {
  const t = Date.now();
  if (t < startLockedUntil) return false;
  startLockedUntil = t + START_LOCK_MS;
  client?.start(levelId);
  return true;
}

/**
 * Host: tell guests which level is highlighted on the map. Repeats are not sent.
 * @param levelId - the level, or null when the host leaves the map
 */
export function browseLevel(levelId: string | null): void {
  // While a start is in flight the server has already cleared the preview; a late null would only draw an error.
  if (!client || lastBrowse === levelId || (levelId === null && Date.now() < startLockedUntil)) return;
  lastBrowse = levelId;
  client.browse(levelId);
}

/**
 * Host: drive the party's truck on the map. Every phone sees it move. Repeats are not sent.
 * @param target - road position in pad units and the level when it is a pad
 */
export function driveTruck(target: MapTarget): void {
  const key = `${target.at}|${target.levelId}`;
  if (!client || lastDrive === key) return;
  lastDrive = key;
  client.drive(target.at, target.levelId);
}

/**
 * Guest: suggest a level to the host; the host sees a marker on that level. Only the server
 * decides whether it counts.
 * @param levelId - the level, or null to withdraw the suggestion
 */
export function suggestLevel(levelId: string | null): void {
  client?.suggest(levelId);
}

/**
 * Build the game host for a level the server started. The seat was told to this phone just
 * before game:start.
 * @param start - the game:start payload
 * @returns the host for the play screen, or null if there is no party connection
 */
export function makeRemoteHost(start: GameStart): RemoteHost | null {
  const { seat } = usePartyStore.getState();
  if (!client || seat === null) return null;
  return new RemoteHost(client, seat, start);
}

/**
 * Host: pause or resume the running level for everyone. The server rejects it from a guest.
 * @param paused - true to pause
 */
export function setGamePaused(paused: boolean): void {
  client?.pause(paused);
}

/**
 * Show or clear this player's AFK bubble for the whole party (a lesson is open mid-match).
 * @param afk - true while the lesson is open
 */
export function setAfk(afk: boolean): void {
  client?.afk(afk);
}

/** Tell the server this phone closed the level intro, so the countdown can start once all have. */
export function introDone(): void {
  client?.introDone();
}

/**
 * The party room, if any.
 * @returns the room view or null
 */
export function currentRoom(): RoomView | null {
  return usePartyStore.getState().room;
}

/**
 * Plain-language handle for tests: forget everything.
 */
export function resetPartyForTests(): void {
  epoch++;
  detach();
  client = null;
  loading = null;
  onGameStart = null;
  reset();
  patch({ connected: false, error: null });
}

/** The words for each server error, short enough for a one-line toast (spec text budget). */
export const PARTY_ERROR_TEXT: Record<ErrorCode, string> = {
  invalid: 'Check the code',
  rateLimited: 'Slow down',
  roomNotFound: 'Party not found',
  roomFull: 'Party is full',
  colorTaken: 'Colour taken',
  notHost: 'Host decides',
  notReady: 'Waiting for friends',
  notInRoom: 'Not in a party',
  alreadyPlaying: 'Game in progress',
  unknownLevel: 'Unknown level',
  notGuest: 'Host drives',
  contentMismatch: 'Update needed',
};
