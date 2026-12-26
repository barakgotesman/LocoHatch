import type { Server, Socket } from 'socket.io';
import { ClientMessages, LEVELS, TICK_MS, intentToCommand } from '@loco/shared';
import type { ClientEvent, ClientPayload, ErrorCode, ServerMessages } from '@loco/shared';
import { COUNTDOWN_MS, GameSession } from '../services/gameSession.js';
import { RateLimiter } from '../services/rateLimit.js';
import type { RoomService } from '../services/rooms.js';
import type { Room } from '../repositories/roomStore.js';

/** Typed server-to-client events, from the shared protocol. */
export type ServerEvents = { [K in keyof ServerMessages]: (payload: ServerMessages[K]) => void };
/** Client events arrive untyped and are parsed with the shared Zod schemas. */
type ClientEvents = { [K in ClientEvent]: (raw: unknown) => void };

export type GameServer = Server<ClientEvents, ServerEvents>;
type GameSocket = Socket<ClientEvents, ServerEvents>;
/** The listener shape every client event really has before validation. */
interface RawSocket {
  on(event: string, listener: (raw: unknown) => void): void;
}

/** How often seats and rooms are checked for expiry. */
const SWEEP_MS = 5_000;

export interface SocketDeps {
  rooms: RoomService;
  now: () => number;
  /** Random int for level seeds. */
  seed: () => number;
  /** Pre-game countdown; tests shorten it. */
  countdownMs?: number;
}

/**
 * Wire socket events to the room service and game sessions. Handlers only validate, rate-limit
 * and delegate: rules stay in the engine, bookkeeping in the room service.
 * @param io - the Socket.IO server
 * @param deps - room service, clock and seed source
 * @returns a stop function that clears the timers (for tests and shutdown)
 */
export function registerSocketHandlers(io: GameServer, deps: SocketDeps): () => void {
  const { rooms } = deps;
  const sessions = new Map<string, GameSession>();

  const broadcast = (room: Room): void => {
    io.to(room.code).emit('room:state', rooms.view(room));
  };

  /** Stop a room's game and return everyone to the lobby. */
  const endSession = (code: string): void => {
    sessions.delete(code);
    rooms.endGame(code);
    const room = rooms.store.get(code);
    if (room) broadcast(room);
  };

  const startSession = (room: Room, levelId: string): void => {
    const session = new GameSession(levelId, deps.seed(), room.players.length, {
      events: (tick, events) => io.to(room.code).emit('game:events', { tick, events }),
      snapshot: (tick, state) => io.to(room.code).emit('game:snapshot', { tick, state }),
      end: () => endSession(room.code),
    });
    session.countdownMs = deps.countdownMs ?? COUNTDOWN_MS;
    sessions.set(room.code, session);
    // Seats were compacted in the lobby; tell each phone which chef it drives for this level.
    for (const p of room.players) if (p.socketId) io.to(p.socketId).emit('room:joined', { code: room.code, seat: p.seat });
    io.to(room.code).emit('game:start', { levelId, seed: session.seed, players: room.players.length, countdownMs: session.countdownMs });
    broadcast(room);
  };

  // One shared clock drives every session in fixed ticks; each session accumulates real time.
  let last = deps.now();
  const tickTimer = setInterval(() => {
    const t = deps.now();
    const dt = t - last;
    last = t;
    for (const session of sessions.values()) session.advance(dt);
  }, TICK_MS / 2);

  const sweepTimer = setInterval(() => {
    const { changed, deleted } = rooms.sweep();
    for (const code of deleted) sessions.delete(code);
    for (const code of changed) {
      const room = rooms.store.get(code);
      if (room) broadcast(room);
    }
  }, SWEEP_MS);

  io.on('connection', (socket: GameSocket) => {
    const limiter = new RateLimiter(deps.now);
    const fail = (code: ErrorCode): void => {
      socket.emit('error', { code });
    };

    /**
     * Register one validated, rate-limited handler.
     * @param event - client event name
     * @param handle - runs with the parsed payload
     */
    const on = <E extends ClientEvent>(event: E, handle: (payload: ClientPayload<E>) => void): void => {
      // Socket.IO's generic listener types do not compose with a generic event here; the payload
      // is untrusted `unknown` either way and is parsed right below.
      (socket as unknown as RawSocket).on(event, (raw) => {
        if (!limiter.take()) return fail('rateLimited');
        const parsed = ClientMessages[event].safeParse(raw);
        if (!parsed.success) return fail('invalid');
        handle(parsed.data as ClientPayload<E>);
      });
    };

    /** Put the socket in its room channel and tell everyone. */
    const seated = (room: Room, seat: number): void => {
      void socket.join(room.code);
      socket.emit('room:joined', { code: room.code, seat });
      broadcast(room);
      // A phone coming back mid-game gets the level and the current state straight away.
      const session = sessions.get(room.code);
      if (session) {
        socket.emit('game:start', {
          levelId: session.levelId,
          seed: session.seed,
          players: room.players.length,
          countdownMs: session.countdownMs,
        });
        socket.emit('game:snapshot', { tick: session.state.tick, state: session.state });
      }
    };

    /** Leave the old socket.io channel, if any, before switching rooms. */
    const leaveChannel = (): void => {
      const old = rooms.find(socket.id)?.room;
      if (old) void socket.leave(old.code);
    };

    on('room:create', ({ color, token }) => {
      leaveChannel();
      const r = rooms.create(socket.id, token, color);
      if (!r.ok) return fail(r.code);
      seated(r.room, r.seat);
    });

    on('room:join', ({ code, color, token }) => {
      leaveChannel();
      const r = rooms.join(code, socket.id, token, color);
      if (!r.ok) return fail(r.code);
      seated(r.room, r.seat);
    });

    on('room:ready', ({ ready }) => {
      const r = rooms.setReady(socket.id, ready);
      if (!r.ok) return fail(r.code);
      broadcast(r.room);
    });

    on('room:color', ({ color }) => {
      const r = rooms.setColor(socket.id, color);
      if (!r.ok) return fail(r.code);
      broadcast(r.room);
    });

    on('room:start', ({ levelId }) => {
      if (!LEVELS[levelId]) return fail('unknownLevel');
      const r = rooms.start(socket.id);
      if (!r.ok) return fail(r.code);
      startSession(r.room, levelId);
    });

    on('room:leave', () => {
      leaveChannel();
      const room = rooms.leave(socket.id);
      if (room && rooms.store.get(room.code)) broadcast(room);
    });

    on('game:intent', (intent) => {
      const found = rooms.find(socket.id);
      if (!found) return fail('notInRoom');
      // The chef index comes from the server-side seat, never from the client.
      sessions.get(found.room.code)?.push(intentToCommand(intent, found.player.seat));
    });

    on('game:emote', ({ emote }) => {
      const found = rooms.find(socket.id);
      if (!found) return fail('notInRoom');
      io.to(found.room.code).emit('game:emote', { seat: found.player.seat, emote });
    });

    socket.on('disconnect', () => {
      const room = rooms.disconnect(socket.id);
      if (room) broadcast(room);
    });
  });

  return () => {
    clearInterval(tickTimer);
    clearInterval(sweepTimer);
  };
}
