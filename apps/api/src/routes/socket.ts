import type { Server, Socket } from 'socket.io';
import { CONTENT_VERSION, ClientMessages, LEVELS, TICK_MS, introCards, intentToCommand } from '@loco/shared';
import type { ClientEvent, ClientPayload, ErrorCode, RoomClosedReason, ServerMessages } from '@loco/shared';
import { COUNTDOWN_MS, GameSession, INTRO_HOLD_MS } from '../services/gameSession.js';
import { AddressGuard, clientAddress } from '../services/addressGuard.js';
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

/** Extra budget for map messages (room:drive, room:suggest): a burst of taps, then a few per second. */
const MAP_BURST = 8;
const MAP_PER_SECOND = 4;

export interface SocketDeps {
  rooms: RoomService;
  now: () => number;
  /** Random int for level seeds. */
  seed: () => number;
  /** Pre-game countdown; tests shorten it. */
  countdownMs?: number;
  /** How long a level with an intro tutorial waits for players to close it; tests set 0 to skip the hold. */
  introHoldMs?: number;
  /** Cap on real time one session may catch up per timer call; tests raise it to finish a level quickly. */
  maxCatchUpMs?: number;
  /** Read the client address from the proxy's X-Forwarded-For (true behind Railway). */
  trustProxy?: boolean;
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
  const guard = new AddressGuard(deps.now);
  /** Seat each socket was last told it has. */
  const toldSeat = new Map<string, number>();

  const tellSeat = (socketId: string, code: string, seat: number): void => {
    toldSeat.set(socketId, seat);
    io.to(socketId).emit('room:joined', { code, seat });
  };

  const broadcast = (room: Room): void => {
    // Lobby seats are compacted when someone leaves; phones must learn their new number.
    for (const p of room.players) {
      if (p.socketId && toldSeat.get(p.socketId) !== p.seat) tellSeat(p.socketId, room.code, p.seat);
    }
    io.to(room.code).emit('room:state', rooms.view(room));
  };

  /** Stop a room's game and return everyone to the party lobby, ready for the next level. */
  const endSession = (code: string): void => {
    sessions.delete(code);
    const room = rooms.endGame(code);
    if (room) broadcast(room);
  };

  /**
   * Tell a room it is gone and detach every socket from its channel.
   * @param code - the closed room's code
   * @param reason - why it closed
   * @param memberSocketIds - sockets that were seated in it
   */
  const announceClosed = (code: string, reason: RoomClosedReason, memberSocketIds: string[]): void => {
    sessions.delete(code);
    io.to(code).emit('room:closed', { reason });
    for (const id of memberSocketIds) toldSeat.delete(id);
    io.in(code).socketsLeave(code);
  };

  const startSession = (room: Room, levelId: string): void => {
    const session = new GameSession(levelId, deps.seed(), room.players.length, {
      events: (tick, events) => io.to(room.code).emit('game:events', { tick, events }),
      snapshot: (tick, state) => io.to(room.code).emit('game:snapshot', { tick, state }),
      end: () => endSession(room.code),
      go: () => io.to(room.code).emit('game:go', { countdownMs: session.countdownMs }),
    });
    session.countdownMs = deps.countdownMs ?? COUNTDOWN_MS;
    // Every player sees the level's intro tutorial on their own phone. The server holds the countdown
    // (and so the game clock) until all of them closed it, or the hold times out, so nobody starts blind.
    if (introCards(levelId).length > 0) session.holdMs = deps.introHoldMs ?? INTRO_HOLD_MS;
    sessions.set(room.code, session);
    // Seats were compacted in the lobby; tell each phone which chef it drives for this level.
    for (const p of room.players) if (p.socketId) tellSeat(p.socketId, room.code, p.seat);
    io.to(room.code).emit('game:start', { levelId, seed: session.seed, players: room.players.length, countdownMs: session.countdownMs, looks: rooms.looks(room), ...(session.holding ? { hold: true } : {}) });
    broadcast(room);
  };

  /**
   * Take a seat's AFK bubble down and tell the room (disconnect, rejoin).
   * @param room - the seat's room
   * @param seat - the seat
   */
  const clearAfk = (room: Room, seat: number): void => {
    const session = sessions.get(room.code);
    if (session?.afk.delete(seat)) io.to(room.code).emit('game:afk', { seat, afk: false });
  };

  /**
   * Release the intro hold once every connected player has closed the intro. Disconnected seats do
   * not block: they would only stall the others (and the hold has a timeout anyway).
   * @param room - the room whose session may be ready to go
   */
  const releaseIfReady = (room: Room): void => {
    const session = sessions.get(room.code);
    if (!session?.holding) return;
    const waiting = room.players.some((p) => p.socketId && !session.introDone.has(p.seat));
    if (!waiting) session.release();
  };

  // One shared clock drives every session in fixed ticks; each session accumulates real time.
  let last = deps.now();
  const tickTimer = setInterval(() => {
    const t = deps.now();
    const dt = t - last;
    last = t;
    for (const [code, session] of sessions) {
      try {
        session.advance(dt, deps.maxCatchUpMs);
      } catch (error) {
        // One broken game must not take every other room down with it.
        console.error(`session ${code} failed`, error);
        endSession(code);
      }
    }
  }, TICK_MS / 2);

  const sweepTimer = setInterval(() => {
    const { changed, deleted } = rooms.sweep();
    guard.sweep();
    for (const code of deleted) {
      sessions.delete(code);
      // Nobody is connected any more; a phone that comes back later learns from roomNotFound.
    }
    for (const code of changed) {
      const room = rooms.store.get(code);
      if (room) broadcast(room);
    }
  }, SWEEP_MS);

  io.on('connection', (socket: GameSocket) => {
    const address = clientAddress(socket.handshake, deps.trustProxy ?? false);
    if (!guard.connect(address)) {
      socket.disconnect(true);
      return;
    }
    const limiter = new RateLimiter(deps.now);
    // Map messages come from taps and re-broadcast the whole room, so they get a tighter budget on top of the general one.
    const mapLimiter = new RateLimiter(deps.now, MAP_BURST, MAP_PER_SECOND);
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
      tellSeat(socket.id, room.code, seat);
      broadcast(room);
      // A phone coming back mid-game gets the level and the current state straight away.
      const session = sessions.get(room.code);
      if (session) {
        // A phone that comes back is no longer reading a lesson; everyone else's bubbles are replayed to it.
        clearAfk(room, seat);
        socket.emit('game:start', {
          levelId: session.levelId,
          seed: session.seed,
          players: room.players.length,
          countdownMs: session.countdownMs,
          looks: rooms.looks(room),
          ...(session.holding ? { hold: true } : {}),
        });
        socket.emit('game:snapshot', { tick: session.state.tick, state: session.state });
        if (session.paused) socket.emit('game:paused', { paused: true });
        for (const other of session.afk) socket.emit('game:afk', { seat: other, afk: true });
      }
    };

    /**
     * Create or join a room. The old room is left only if the request succeeds, so a mistyped
     * code never cuts a phone off from the room it is in.
     * @param attempt - the room service call
     */
    const enter = (attempt: () => ReturnType<RoomService['join']>, contentVersion?: number): void => {
      // Per address, so reconnecting does not buy more room-code guesses.
      if (!guard.allowEntry(address)) return fail('rateLimited');
      // A phone built from different content would disagree about the levels. Older clients send
      // no version and are let in, so this never locks out a build that predates the check.
      if (contentVersion !== undefined && contentVersion !== CONTENT_VERSION) return fail('contentMismatch');
      const old = rooms.find(socket.id)?.room;
      const r = attempt();
      if (!r.ok) return fail(r.code);
      if (old && old !== r.room) {
        void socket.leave(old.code);
        if (rooms.store.get(old.code)) broadcast(old);
      }
      seated(r.room, r.seat);
    };

    on('room:create', ({ color, token, skin, hat, contentVersion }) => enter(() => rooms.create(socket.id, token, color, { skin, hat }), contentVersion));

    on('room:join', ({ code, color, token, skin, hat, contentVersion }) => enter(() => rooms.join(code, socket.id, token, color, { skin, hat }), contentVersion));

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

    on('room:skin', ({ skin, hat }) => {
      const r = rooms.setSkin(socket.id, skin, hat);
      if (!r.ok) return fail(r.code);
      broadcast(r.room);
    });

    on('room:start', ({ levelId }) => {
      // Own keys only: "constructor" and friends would otherwise pass and crash the server.
      if (!Object.hasOwn(LEVELS, levelId)) return fail('unknownLevel');
      const r = rooms.start(socket.id);
      if (!r.ok) return fail(r.code);
      startSession(r.room, levelId);
    });

    on('room:browse', ({ levelId }) => {
      // Same check as room:start: only real level ids reach the room state everyone receives.
      if (levelId !== null && !Object.hasOwn(LEVELS, levelId)) return fail('unknownLevel');
      const r = rooms.browse(socket.id, levelId);
      if (!r.ok) return fail(r.code);
      broadcast(r.room);
    });

    on('room:drive', ({ at, levelId }) => {
      if (!mapLimiter.take()) return fail('rateLimited');
      // Only real level ids reach the room state everyone receives.
      if (levelId !== null && !Object.hasOwn(LEVELS, levelId)) return fail('unknownLevel');
      const r = rooms.drive(socket.id, at, levelId);
      if (!r.ok) return fail(r.code);
      broadcast(r.room);
    });

    on('room:suggest', ({ levelId }) => {
      if (!mapLimiter.take()) return fail('rateLimited');
      if (levelId !== null && !Object.hasOwn(LEVELS, levelId)) return fail('unknownLevel');
      const r = rooms.suggest(socket.id, levelId);
      if (!r.ok) return fail(r.code);
      broadcast(r.room);
    });

    on('room:close', () => {
      const found = rooms.find(socket.id);
      const members = found?.room.players.flatMap((p) => (p.socketId ? [p.socketId] : [])) ?? [];
      const r = rooms.close(socket.id);
      if (!r.ok) return fail(r.code);
      announceClosed(r.room.code, 'host', members);
    });

    on('room:leave', () => {
      // A host has no "leave": walking out is the same as closing, so the party ends for everybody
      // and the game stops, rather than quietly handing the party to someone else.
      const mine = rooms.find(socket.id);
      if (mine && mine.player.seat === mine.room.hostSeat) {
        const members = mine.room.players.flatMap((p) => (p.socketId ? [p.socketId] : []));
        const closed = rooms.close(socket.id);
        if (closed.ok) announceClosed(closed.room.code, 'host', members);
        return;
      }
      const old = rooms.find(socket.id)?.room;
      if (old) void socket.leave(old.code);
      toldSeat.delete(socket.id);
      const room = rooms.leave(socket.id);
      if (room && rooms.store.get(room.code)) broadcast(room);
    });

    on('game:pause', ({ paused }) => {
      const found = rooms.find(socket.id);
      if (!found) return fail('notInRoom');
      // Only the host may pause or resume; a guest's attempt changes nothing.
      if (found.player.seat !== found.room.hostSeat) return fail('notHost');
      const session = sessions.get(found.room.code);
      if (!session || session.finished || session.paused === paused) return;
      session.paused = paused;
      io.to(found.room.code).emit('game:paused', { paused });
    });

    on('game:afk', ({ afk }) => {
      const found = rooms.find(socket.id);
      if (!found) return fail('notInRoom');
      const session = sessions.get(found.room.code);
      // Presentation only: it never pauses or holds anything. The start-of-match intro uses game:introDone instead.
      if (!session || session.finished || session.holding || session.afk.has(found.player.seat) === afk) return;
      if (afk) session.afk.add(found.player.seat);
      else session.afk.delete(found.player.seat);
      io.to(found.room.code).emit('game:afk', { seat: found.player.seat, afk });
    });

    on('game:introDone', () => {
      const found = rooms.find(socket.id);
      if (!found) return fail('notInRoom');
      const session = sessions.get(found.room.code);
      if (!session?.holding) return;
      session.introDone.add(found.player.seat);
      releaseIfReady(found.room);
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
      guard.disconnect(address);
      toldSeat.delete(socket.id);
      const mine = rooms.find(socket.id);
      const room = rooms.disconnect(socket.id);
      if (mine) clearAfk(mine.room, mine.player.seat);
      if (room) {
        broadcast(room);
        // A phone that drops while the others are done with the intro must not hold them up.
        releaseIfReady(room);
      }
    });
  });

  return () => {
    clearInterval(tickTimer);
    clearInterval(sweepTimer);
  };
}
