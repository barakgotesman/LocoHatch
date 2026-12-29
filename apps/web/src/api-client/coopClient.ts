import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { CONTENT_VERSION } from '@loco/shared';
import type { ChefColor, ChefLook, ClientEvent, ClientPayload, Emote, Intent, ServerMessages } from '@loco/shared';
import { playerToken } from '../storage/playerToken';

/** Default co-op port of `npm run dev:api`. */
const DEV_API_PORT = 3001;

/**
 * Where the co-op server lives. Production sets VITE_SERVER_URL (Railway). In dev, use the same
 * host the page came from, so a phone on the LAN reaches the PC's API too.
 * @returns base URL
 */
export function serverUrl(): string {
  const fromEnv = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (fromEnv) return fromEnv;
  return `${window.location.protocol}//${window.location.hostname}:${DEV_API_PORT}`;
}

type Listener<E extends keyof ServerMessages> = (payload: ServerMessages[E]) => void;

/**
 * The only socket code in the web app (spec 7 layout). Sends intents and lobby requests, and
 * hands server messages to listeners. It holds no game rules and no game state.
 */
export class CoopClient {
  private readonly socket: Socket;

  /**
   * Connects at once; Socket.IO reconnects by itself after a drop.
   * @param url - server base URL
   */
  constructor(url = serverUrl()) {
    this.socket = io(url, { transports: ['websocket'], reconnectionDelayMax: 3_000 });
  }

  /** @returns true while connected */
  get connected(): boolean {
    return this.socket.connected;
  }

  /**
   * Listen to a server message.
   * @param event - server event name
   * @param fn - handler
   * @returns unsubscribe function
   */
  on<E extends keyof ServerMessages>(event: E, fn: Listener<E>): () => void {
    // Socket.IO's listener generics do not accept a generic event name; payload types come from
    // the shared protocol instead.
    const raw = this.socket as unknown as { on(e: string, f: (p: unknown) => void): void; off(e: string, f: (p: unknown) => void): void };
    const handler = (p: unknown) => fn(p as ServerMessages[E]);
    raw.on(event, handler);
    return () => raw.off(event, handler);
  }

  /**
   * Connection status changes, for the lobby's "reconnecting" state.
   * @param fn - called with true on connect, false on disconnect
   * @returns unsubscribe function
   */
  onConnection(fn: (connected: boolean) => void): () => void {
    const up = () => fn(true);
    const down = () => fn(false);
    this.socket.on('connect', up);
    this.socket.on('disconnect', down);
    return () => {
      this.socket.off('connect', up);
      this.socket.off('disconnect', down);
    };
  }

  /**
   * Send a typed client message.
   * @param event - client event name
   * @param payload - its payload (validated again on the server)
   */
  private send<E extends ClientEvent>(event: E, payload: ClientPayload<E>): void {
    this.socket.emit(event, payload);
  }

  /**
   * @param color - chef color for the new room
   * @param look - skin and hat colour to wear
   */
  create(color: ChefColor, look: ChefLook): void {
    this.send('room:create', { color, token: playerToken(), skin: look.skin, hat: look.hat, contentVersion: CONTENT_VERSION });
  }

  /**
   * @param code - 4-letter room code
   * @param color - wanted chef color
   * @param look - skin and hat colour to wear
   */
  join(code: string, color: ChefColor, look: ChefLook): void {
    this.send('room:join', { code, color, token: playerToken(), skin: look.skin, hat: look.hat, contentVersion: CONTENT_VERSION });
  }

  /** @param ready - ready flag */
  ready(ready: boolean): void {
    this.send('room:ready', { ready });
  }

  /** @param color - new chef color */
  color(color: ChefColor): void {
    this.send('room:color', { color });
  }

  /** @param look - new skin and hat colour (cosmetic; shown to everyone in the room) */
  skin(look: ChefLook): void {
    this.send('room:skin', { skin: look.skin, hat: look.hat });
  }

  /** @param levelId - level to start (host only) */
  start(levelId: string): void {
    this.send('room:start', { levelId });
  }

  /** @param levelId - the level highlighted on the host's map, or null when not browsing (host only) */
  browse(levelId: string | null): void {
    this.send('room:browse', { levelId });
  }

  /**
   * @param at - road position in pad units (host only)
   * @param levelId - the level whose pad it is, or null for a spot between pads
   */
  drive(at: number, levelId: string | null): void {
    this.send('room:drive', { at, levelId });
  }

  /** @param levelId - the level a guest suggests to the host, or null to withdraw it */
  suggest(levelId: string | null): void {
    this.send('room:suggest', { levelId });
  }

  /** End the party for everyone (host only). */
  closeRoom(): void {
    this.send('room:close', {});
  }

  /** Leave the room. */
  leave(): void {
    this.send('room:leave', {});
  }

  /** @param intent - a player intent; the server decides which chef it moves */
  intent(intent: Intent): void {
    this.send('game:intent', intent);
  }

  /** @param paused - pause (true) or resume (false) the level for everyone; the server only accepts it from the host */
  pause(paused: boolean): void {
    this.send('game:pause', { paused });
  }

  /** @param afk - this player has a lesson open mid-match (everyone sees a bubble over the chef) */
  afk(afk: boolean): void {
    this.send('game:afk', { afk });
  }

  /** Tell the server this phone closed the level's intro tutorial (the countdown waits for everyone). */
  introDone(): void {
    this.send('game:introDone', {});
  }

  /** @param emote - quick emote */
  emote(emote: Emote): void {
    this.send('game:emote', { emote });
  }

  /** Close the connection for good. */
  close(): void {
    this.socket.disconnect();
  }
}
