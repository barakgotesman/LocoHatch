import type { LevelDef, Vec } from '../content/types.js';
import { isWalkable } from './grid.js';
import { isMoverTile, moverEvents } from './movers.js';
import type { GameEvent, GameState } from './types.js';

/**
 * Moving obstacles, after everything else moved. Emits the cart cues for the tick the state is
 * about to reach, and moves any chef a mover has just arrived on to the nearest free tile, with
 * no penalty (the walk resumes on the next tick). Positions come from the tick alone.
 * @param s - working copy of the state (its tick is not yet incremented)
 * @param level - level definition
 * @param events - event sink
 */
export function updateMovers(s: GameState, level: LevelDef, events: GameEvent[]): void {
  if (!level.movers) return;
  const tick = s.tick + 1;
  events.push(...moverEvents(level, tick));
  for (const chef of s.chefs) {
    const here = { x: Math.round(chef.pos.x), y: Math.round(chef.pos.y) };
    if (!isMoverTile(level, here, tick)) continue;
    const to = nearestFreeTile(level, here, tick);
    if (!to) continue;
    chef.pos = to;
    chef.path = [];
    chef.dashing = false;
    events.push({ type: 'nudged', chef: chef.id });
  }
}

/**
 * Nearest tile (fixed neighbour order, so ties always resolve the same way) a chef can stand on
 * at a tick: inside the truck, not a station, not under a mover.
 * @param level - level definition
 * @param from - the tile the chef is on
 * @param tick - game tick
 * @returns the tile, or null if the whole truck is blocked
 */
export function nearestFreeTile(level: LevelDef, from: Vec, tick: number): Vec | null {
  const seen = new Set<string>([`${from.x},${from.y}`]);
  const queue: Vec[] = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]!;
    for (const d of [
      { x: 0, y: -1 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: -1, y: 0 },
    ]) {
      const next = { x: cur.x + d.x, y: cur.y + d.y };
      const k = `${next.x},${next.y}`;
      if (seen.has(k)) continue;
      seen.add(k);
      // Walk through anything floor-like; only stations and the walls stop the search.
      if (!isWalkable(level, next)) continue;
      if (!isMoverTile(level, next, tick)) return next;
      queue.push(next);
    }
  }
  return null;
}
