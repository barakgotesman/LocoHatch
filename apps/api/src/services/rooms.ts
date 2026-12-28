import { CHEF_COLORS, CHEF_SKINS, DEFAULT_SKIN, LEVEL_ORDER, MAX_PLAYERS, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@loco/shared';
import type { ChefColor, ChefSkinId, ErrorCode, HatColorId, RoomView, SeatLook } from '@loco/shared';
import { RoomStore } from '../repositories/roomStore.js';
import type { Player, Room } from '../repositories/roomStore.js';

/** Seconds a dropped player keeps their seat (spec 6). */
export const RECONNECT_WINDOW_MS = 30_000;

/** How long a host may be offline before another connected player takes over the party. */
export const HOST_GRACE_MS = 10_000;

/** Most rooms held at once, so room spam cannot exhaust the single instance. */
export const MAX_ROOMS = 500;

/** A requested cosmetic look; both parts optional (older clients) and already validated by the protocol. */
export interface LookRequest {
  skin?: ChefSkinId;
  hat?: HatColorId;
}

export type Result<T> = ({ ok: true } & T) | { ok: false; code: ErrorCode };

/** Everything the service needs from the outside world, injected so tests control time and luck. */
export interface RoomDeps {
  now: () => number;
  random: () => number;
}

/**
 * Room lifecycle for co-op: create, join by code, ready up, pick colors, leave, drop and
 * reconnect. Pure bookkeeping over the in-memory store; sockets and the game loop live elsewhere.
 */
export class RoomService {
  readonly store = new RoomStore();

  /**
   * @param deps - clock and randomness
   * @param maxRooms - room cap
   */
  constructor(
    private readonly deps: RoomDeps,
    private readonly maxRooms = MAX_ROOMS,
  ) {}

  /**
   * Open a new room with the caller as host in seat 0.
   * @param socketId - caller's socket
   * @param token - caller's reconnect token
   * @param color - chosen chef color
   * @param look - optional skin and hat
   * @returns the room and seat
   */
  create(socketId: string, token: string, color: ChefColor, look: LookRequest = {}): Result<{ room: Room; seat: number }> {
    // Checked before leaving, so a refused caller keeps the room they are in.
    if (this.store.size >= this.maxRooms) return { ok: false, code: 'rateLimited' };
    this.leave(socketId);
    const room: Room = { code: this.freshCode(), hostSeat: 0, phase: 'lobby', players: [], browsing: null, truck: null, emptySince: null };
    room.players.push(newPlayer(0, color, token, socketId, look));
    this.store.add(room);
    return { ok: true, room, seat: 0 };
  }

  /**
   * Join a room by code, or reclaim a seat after a dropped connection (same token).
   * @param code - room code (already upper-cased by the schema)
   * @param socketId - caller's socket
   * @param token - caller's reconnect token
   * @param color - preferred chef color; if taken the first free color is used (ignored on reconnect)
   * @param look - optional skin and hat (ignored on reconnect)
   * @returns the room and seat, or why not
   */
  join(code: string, socketId: string, token: string, color: ChefColor, look: LookRequest = {}): Result<{ room: Room; seat: number }> {
    const room = this.store.get(code);
    if (!room) return { ok: false, code: 'roomNotFound' };

    const current = this.find(socketId);
    const back = room.players.find((p) => p.token === token);
    if (back) {
      // A socket holds one seat: give up any other, or it would look connected for ever.
      if (current && current.player !== back) this.leave(socketId);
      // Reconnect: the old socket (if still around) loses the seat to the new one.
      if (back.socketId && back.socketId !== socketId) this.store.unbindSocket(back.socketId);
      back.socketId = socketId;
      back.disconnectedAt = null;
      room.emptySince = null;
      this.store.bindSocket(socketId, code);
      return { ok: true, room, seat: back.seat };
    }

    // Already seated here: leaving and re-joining could delete the room being joined.
    if (current?.room === room) return { ok: true, room, seat: current.player.seat };
    if (room.phase !== 'lobby') return { ok: false, code: 'alreadyPlaying' };
    if (room.players.length >= MAX_PLAYERS) return { ok: false, code: 'roomFull' };
    // Nobody picks a colour before joining: a guest takes the wanted colour if it is free, else the first free one, and chooses properly once in the party.
    const free = CHEF_COLORS.find((c) => c === color && !room.players.some((p) => p.color === c)) ?? CHEF_COLORS.find((c) => !room.players.some((p) => p.color === c));
    if (!free) return { ok: false, code: 'roomFull' };

    this.leave(socketId);
    const seat = room.players.length;
    room.players.push(newPlayer(seat, free, token, socketId, look));
    room.emptySince = null;
    this.store.bindSocket(socketId, code);
    return { ok: true, room, seat };
  }

  /**
   * Toggle ready in the lobby.
   * @param socketId - caller's socket
   * @param ready - new ready flag
   * @returns the room
   */
  setReady(socketId: string, ready: boolean): Result<{ room: Room }> {
    const found = this.find(socketId);
    if (!found) return { ok: false, code: 'notInRoom' };
    if (found.room.phase !== 'lobby') return { ok: false, code: 'alreadyPlaying' };
    found.player.ready = ready;
    return { ok: true, room: found.room };
  }

  /**
   * Change chef color in the lobby.
   * @param socketId - caller's socket
   * @param color - wanted color
   * @returns the room
   */
  setColor(socketId: string, color: ChefColor): Result<{ room: Room }> {
    const found = this.find(socketId);
    if (!found) return { ok: false, code: 'notInRoom' };
    if (found.room.phase !== 'lobby') return { ok: false, code: 'alreadyPlaying' };
    if (found.room.players.some((p) => p.color === color && p !== found.player)) return { ok: false, code: 'colorTaken' };
    found.player.color = color;
    return { ok: true, room: found.room };
  }

  /**
   * Change skin and hat colour in the lobby. Purely cosmetic: nothing else depends on it and
   * several players may wear the same skin.
   * @param socketId - caller's socket
   * @param skin - wanted skin
   * @param hat - wanted hat colour; the skin's own default when omitted
   * @returns the room
   */
  setSkin(socketId: string, skin: ChefSkinId, hat?: HatColorId): Result<{ room: Room }> {
    const found = this.find(socketId);
    if (!found) return { ok: false, code: 'notInRoom' };
    if (found.room.phase !== 'lobby') return { ok: false, code: 'alreadyPlaying' };
    found.player.skin = skin;
    found.player.hat = hat ?? CHEF_SKINS[skin].defaultHat;
    return { ok: true, room: found.room };
  }

  /**
   * What each seat looks like, in seat order, for game:start.
   * @param room - the room
   * @returns one look per player
   */
  looks(room: Room): SeatLook[] {
    return room.players.map((p) => ({ color: p.color, skin: p.skin, hat: p.hat }));
  }

  /**
   * Host starts the game for the whole party. Guests being ready is optional: the host decides.
   * Everyone seated plays (a seat whose phone is mid-reconnect gets the game when it rejoins).
   * @param socketId - caller's socket
   * @returns the room, now in the playing phase
   */
  start(socketId: string): Result<{ room: Room }> {
    const found = this.find(socketId);
    if (!found) return { ok: false, code: 'notInRoom' };
    const { room, player } = found;
    if (player.seat !== room.hostSeat) return { ok: false, code: 'notHost' };
    if (room.phase !== 'lobby') return { ok: false, code: 'alreadyPlaying' };
    room.phase = 'playing';
    room.browsing = null;
    clearSuggestions(room);
    return { ok: true, room };
  }

  /**
   * Host tells the party which level is highlighted on the map (live preview for guests).
   * @param socketId - caller's socket
   * @param levelId - the level, or null when the host stops browsing; already checked by the caller
   * @returns the room
   */
  browse(socketId: string, levelId: string | null): Result<{ room: Room }> {
    const found = this.find(socketId);
    if (!found) return { ok: false, code: 'notInRoom' };
    if (found.player.seat !== found.room.hostSeat) return { ok: false, code: 'notHost' };
    if (found.room.phase !== 'lobby') return { ok: false, code: 'alreadyPlaying' };
    found.room.browsing = levelId;
    return { ok: true, room: found.room };
  }

  /**
   * Host drives the party's truck on the map; every phone sees it. The server owns the position:
   * a pad's exact spot comes from the level order, and anything past the last level is refused.
   * (Which levels are open is progress kept on the host's phone, so it is the host's map that
   * decides what may be driven to; the server only checks the level exists.)
   * @param socketId - caller's socket
   * @param at - road position in pad units (ignored when `levelId` is given)
   * @param levelId - the pad driven to, or null for a spot between pads; must be a real level
   * @returns the room
   */
  drive(socketId: string, at: number, levelId: string | null): Result<{ room: Room }> {
    const found = this.find(socketId);
    if (!found) return { ok: false, code: 'notInRoom' };
    if (found.player.seat !== found.room.hostSeat) return { ok: false, code: 'notHost' };
    if (found.room.phase !== 'lobby') return { ok: false, code: 'alreadyPlaying' };
    const last = LEVEL_ORDER.length - 1;
    let position = at;
    if (levelId !== null) {
      const index = LEVEL_ORDER.indexOf(levelId);
      if (index < 0) return { ok: false, code: 'unknownLevel' };
      position = index;
    } else if (at > last) {
      return { ok: false, code: 'unknownLevel' };
    }
    // Hundredths of a pad are plenty and keep the broadcast small.
    found.room.truck = { at: Math.round(position * 100) / 100, levelId };
    return { ok: true, room: found.room };
  }

  /**
   * A guest suggests a level to the host (or withdraws it with null). One suggestion per player,
   * and it is shown only to the extent the host looks at the map: nothing happens until the host acts.
   * @param socketId - caller's socket
   * @param levelId - a real level id, or null to withdraw
   * @returns the room
   */
  suggest(socketId: string, levelId: string | null): Result<{ room: Room }> {
    const found = this.find(socketId);
    if (!found) return { ok: false, code: 'notInRoom' };
    if (found.player.seat === found.room.hostSeat) return { ok: false, code: 'notGuest' };
    if (found.room.phase !== 'lobby') return { ok: false, code: 'alreadyPlaying' };
    if (levelId !== null && !LEVEL_ORDER.includes(levelId)) return { ok: false, code: 'unknownLevel' };
    found.player.suggestion = levelId;
    return { ok: true, room: found.room };
  }

  /**
   * Host ends the party for everybody. The room is deleted at once.
   * @param socketId - caller's socket
   * @returns the room that was closed
   */
  close(socketId: string): Result<{ room: Room }> {
    const found = this.find(socketId);
    if (!found) return { ok: false, code: 'notInRoom' };
    if (found.player.seat !== found.room.hostSeat) return { ok: false, code: 'notHost' };
    this.store.delete(found.room.code);
    return { ok: true, room: found.room };
  }

  /**
   * Back to the lobby after a level ends: ready flags and the map preview are cleared, seats
   * whose reconnect window ran out during the game are freed, and a host who is gone hands the
   * party to a connected player. The room is reusable for the next level.
   * @param code - room code
   * @returns the room, or null if it no longer exists
   */
  endGame(code: string): Room | null {
    const room = this.store.get(code);
    if (!room) return null;
    room.phase = 'lobby';
    room.browsing = null;
    clearSuggestions(room);
    for (const p of room.players) p.ready = false;
    const now = this.deps.now();
    for (const p of room.players.filter((q) => q.disconnectedAt !== null && now - q.disconnectedAt >= RECONNECT_WINDOW_MS)) {
      this.removePlayer(room, p);
    }
    if (!this.store.get(code)) return null;
    this.ensureLiveHost(room);
    return room;
  }

  /**
   * Leave on purpose. In the lobby the seat is freed at once; during a game it behaves like a
   * drop, so the chef stays (idle) and the engine's chef list never changes mid-level.
   * @param socketId - caller's socket
   * @returns the room the caller was in, if any
   */
  leave(socketId: string): Room | null {
    const found = this.find(socketId);
    if (!found) return null;
    const { room, player } = found;
    this.store.unbindSocket(socketId);
    if (room.phase === 'playing') {
      player.socketId = null;
      player.disconnectedAt = this.deps.now();
      // Leaving on purpose is not a blip: the party moves on to someone who is still here.
      if (player.seat === room.hostSeat) this.ensureLiveHost(room);
    } else {
      this.removePlayer(room, player);
    }
    this.markIfEmpty(room);
    return room;
  }

  /**
   * A socket dropped without saying goodbye. The seat is held for RECONNECT_WINDOW_MS.
   * @param socketId - the dropped socket
   * @returns the room it was in, if any
   */
  disconnect(socketId: string): Room | null {
    const found = this.find(socketId);
    if (!found) return null;
    this.store.unbindSocket(socketId);
    found.player.socketId = null;
    found.player.disconnectedAt = this.deps.now();
    this.markIfEmpty(found.room);
    return found.room;
  }

  /**
   * Expire seats whose reconnect window has passed, and rooms nobody is connected to.
   * Call periodically.
   * @returns codes of rooms whose membership changed, and codes of deleted rooms
   */
  sweep(): { changed: string[]; deleted: string[] } {
    const now = this.deps.now();
    const changed: string[] = [];
    const deleted: string[] = [];
    for (const room of this.store.all()) {
      if (room.emptySince !== null && now - room.emptySince >= RECONNECT_WINDOW_MS) {
        this.store.delete(room.code);
        deleted.push(room.code);
        continue;
      }
      // A host who stays offline past the grace period hands the party to a connected player.
      const host = room.players[room.hostSeat];
      if (host?.disconnectedAt != null && now - host.disconnectedAt >= HOST_GRACE_MS && this.ensureLiveHost(room)) {
        changed.push(room.code);
      }
      // In a game, an expired seat stays as an idle chef; only lobby seats are freed.
      if (room.phase !== 'lobby') continue;
      const expired = room.players.filter((p) => p.disconnectedAt !== null && now - p.disconnectedAt >= RECONNECT_WINDOW_MS);
      if (expired.length === 0) continue;
      for (const p of expired) this.removePlayer(room, p);
      if (!changed.includes(room.code)) changed.push(room.code);
    }
    return { changed, deleted };
  }

  /**
   * Room and player behind a socket.
   * @param socketId - the socket
   * @returns both, or null
   */
  find(socketId: string): { room: Room; player: Player } | null {
    const room = this.store.roomOfSocket(socketId);
    const player = room?.players.find((p) => p.socketId === socketId);
    return room && player ? { room, player } : null;
  }

  /**
   * What everyone in the room may see (no tokens or socket ids).
   * @param room - the room
   * @returns the public view
   */
  view(room: Room): RoomView {
    return {
      code: room.code,
      hostSeat: room.hostSeat,
      phase: room.phase,
      browsing: room.browsing,
      truck: room.truck,
      // The host drives, so a suggestion left from before a host change is not shown; seats that are
      // gone take their suggestion with them because it lives on the player.
      suggestions: room.players.flatMap((p) => (p.suggestion !== null && p.seat !== room.hostSeat ? [{ seat: p.seat, levelId: p.suggestion }] : [])),
      players: room.players.map((p) => ({ seat: p.seat, color: p.color, skin: p.skin, hat: p.hat, ready: p.ready, connected: p.socketId !== null })),
    };
  }

  /**
   * Draw codes until one is free. 24^4 = 331,776 codes, so collisions are rare and short.
   * @returns an unused room code
   */
  private freshCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        code += ROOM_CODE_ALPHABET[Math.floor(this.deps.random() * ROOM_CODE_ALPHABET.length)];
      }
      if (!this.store.get(code)) return code;
    }
  }

  /**
   * Drop a player from a lobby and keep seats compact (seat = chef index at game start). The
   * host role follows the player, not the seat number, so it survives the renumbering.
   * @param room - the room
   * @param player - who leaves
   */
  private removePlayer(room: Room, player: Player): void {
    const host = room.players[room.hostSeat];
    room.players = room.players.filter((p) => p !== player);
    room.players.forEach((p, i) => (p.seat = i));
    if (room.players.length === 0) {
      this.store.delete(room.code);
      return;
    }
    if (host && host !== player) {
      room.hostSeat = host.seat;
    } else {
      // The host left: the longest-standing connected player inherits the role.
      room.hostSeat = Math.max(0, room.players.findIndex((p) => p.socketId !== null));
    }
  }

  /**
   * Make sure the host is someone who is connected, if anyone else is.
   * @param room - the room
   * @returns true when the host changed
   */
  private ensureLiveHost(room: Room): boolean {
    if (room.players[room.hostSeat]?.socketId) return false;
    const next = room.players.find((p) => p.socketId !== null);
    if (!next || next.seat === room.hostSeat) return false;
    room.hostSeat = next.seat;
    return true;
  }

  /**
   * Start the empty-room timer when nobody is connected any more.
   * @param room - the room
   */
  private markIfEmpty(room: Room): void {
    if (room.players.length > 0 && room.players.every((p) => p.socketId === null)) room.emptySince ??= this.deps.now();
  }
}

/**
 * Forget every guest's level suggestion (a level started or ended).
 * @param room - the room
 */
function clearSuggestions(room: Room): void {
  for (const p of room.players) p.suggestion = null;
}

/**
 * A freshly seated, connected, not-ready player.
 * @param seat - seat index
 * @param color - chef color
 * @param token - reconnect token
 * @param socketId - current socket
 * @param look - requested skin and hat; missing parts fall back to the classic chef
 * @returns the player record
 */
function newPlayer(seat: number, color: ChefColor, token: string, socketId: string, look: LookRequest): Player {
  const skin = look.skin ?? DEFAULT_SKIN;
  return { seat, color, skin, hat: look.hat ?? CHEF_SKINS[skin].defaultHat, token, socketId, ready: false, suggestion: null, disconnectedAt: null };
}
