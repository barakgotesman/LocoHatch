import type { ChefColor, ChefSkinId, HatColorId, TruckView } from '@loco/shared';

/** One seat in a room. `token` lets a dropped phone reclaim it; it is never broadcast. */
export interface Player {
  seat: number;
  color: ChefColor;
  /** Cosmetic only. */
  skin: ChefSkinId;
  hat: HatColorId;
  token: string;
  /** Null while disconnected. */
  socketId: string | null;
  ready: boolean;
  /** Level this guest suggested to the host on the map, or null. Cleared when a level starts. */
  suggestion: string | null;
  /** Epoch ms when the connection dropped, or null while connected. */
  disconnectedAt: number | null;
}

export interface Room {
  code: string;
  hostSeat: number;
  phase: 'lobby' | 'playing';
  players: Player[];
  /** Level the host is looking at on the map (live preview for guests), or null. */
  browsing: string | null;
  /** The party's truck on the map, set by the host; null until the host first drives. */
  truck: TruckView | null;
  /** Epoch ms since nobody has been connected, or null. */
  emptySince: number | null;
}

/**
 * In-memory rooms (spec: single Railway instance, a restart ends games). Keeps a socket index
 * so every incoming message finds its room in O(1).
 */
export class RoomStore {
  private readonly rooms = new Map<string, Room>();
  private readonly socketRoom = new Map<string, string>();

  /**
   * @param code - room code
   * @returns the room or undefined
   */
  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  /** @returns every room */
  all(): Room[] {
    return [...this.rooms.values()];
  }

  /**
   * Store a new room and index its players' sockets.
   * @param room - the room
   */
  add(room: Room): void {
    this.rooms.set(room.code, room);
    for (const p of room.players) if (p.socketId) this.socketRoom.set(p.socketId, room.code);
  }

  /**
   * Remove a room and its socket index entries.
   * @param code - room code
   */
  delete(code: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    for (const p of room.players) if (p.socketId) this.socketRoom.delete(p.socketId);
    this.rooms.delete(code);
  }

  /**
   * @param socketId - a socket
   * @param code - the room it now belongs to
   */
  bindSocket(socketId: string, code: string): void {
    this.socketRoom.set(socketId, code);
  }

  /** @param socketId - a socket that no longer belongs to any room */
  unbindSocket(socketId: string): void {
    this.socketRoom.delete(socketId);
  }

  /**
   * @param socketId - a socket
   * @returns the room it is in, if any
   */
  roomOfSocket(socketId: string): Room | undefined {
    const code = this.socketRoom.get(socketId);
    return code ? this.rooms.get(code) : undefined;
  }

  /** @returns number of rooms, for /health and tests */
  get size(): number {
    return this.rooms.size;
  }
}
