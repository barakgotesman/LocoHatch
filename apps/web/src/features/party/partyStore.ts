import { create } from 'zustand';
import type { ErrorCode, RoomView } from '@loco/shared';

/**
 * A short message about something that happened to the party that the player did not do
 * themselves. The party screen shows it once as a one-line toast.
 */
export type PartyNotice =
  /** The host closed the party. */
  | 'closed'
  /** Everyone was away too long and the server dropped the room (or the server restarted). */
  | 'gone'
  /** This player is now the host. */
  | 'youAreHost';

/**
 * What the app knows about the party the player is in. The socket itself lives in
 * partyService.ts; this store is plain state, so Home, the map and the party screen can all read
 * it without pulling the socket library into the first load.
 */
export interface PartyState {
  /** The room as the server last described it; null while in no party. */
  room: RoomView | null;
  /** The chef seat this phone holds in the room. */
  seat: number | null;
  /** True while the socket is up. */
  connected: boolean;
  /** True after a drop while a party exists: the seat is held and the phone is trying to get back. */
  rejoining: boolean;
  /** Last error the server answered with, for a toast. */
  error: ErrorCode | null;
  notice: PartyNotice | null;
  /** True while a create or join request is in flight. */
  busy: boolean;
}

/** Zustand store of the party. Mutated only by partyService.ts. */
export const usePartyStore = create<PartyState>(() => ({
  room: null,
  seat: null,
  connected: false,
  rejoining: false,
  error: null,
  notice: null,
  busy: false,
}));

/**
 * Whether this phone is the party's host.
 * @param s - party state
 * @returns true for the host of an open party
 */
export function selectIsHost(s: PartyState): boolean {
  return s.room !== null && s.seat !== null && s.seat === s.room.hostSeat;
}

/**
 * How many seats are filled and how many of those phones are online.
 * @param room - the room
 * @returns seated count and connected count
 */
export function partyCounts(room: RoomView): { seated: number; online: number } {
  return { seated: room.players.length, online: room.players.filter((p) => p.connected).length };
}
