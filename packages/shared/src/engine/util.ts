import type { BlockReason, ChefState, GameEvent } from './types.js';

/**
 * Deep copy of plain JSON state. The engine clones then mutates the copy, so callers'
 * states are never touched and replays stay trivially correct.
 * @param value - any JSON-serializable value
 * @returns an independent copy
 */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Report a refused action: pushes the `blocked` event the clients shake and sound on.
 * @param events - event sink
 * @param chef - the chef whose action was refused
 * @param reason - why it was refused
 */
export function blockReason(events: GameEvent[], chef: ChefState, reason: BlockReason): void {
  events.push({ type: 'blocked', chef: chef.id, reason });
}
