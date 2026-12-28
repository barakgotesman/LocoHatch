import type { LevelDef, StationDef, Vec } from '../content/types.js';
import { MOVER_LOOKAHEAD_TILES } from '../content/movers.js';
import { CHEF_SPEED, TICKS_PER_SEC } from './constants.js';
import { isMoverTile, riderIds, stationPos } from './movers.js';

const NEIGHBOURS: readonly Vec[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

const blockedCache = new WeakMap<LevelDef, Set<string>>();

/**
 * Key for a tile in a Set.
 * @param v - tile
 * @returns "x,y"
 */
export function key(v: Vec): string {
  return `${v.x},${v.y}`;
}

/**
 * Tiles occupied by stations, which chefs cannot walk through. Cached per level.
 * @param level - level definition
 * @returns set of tile keys
 */
function blockedTiles(level: LevelDef): Set<string> {
  let set = blockedCache.get(level);
  if (!set) {
    // A station that rides a mover is not a fixed wall: its tile is decided by the tick (movers.ts).
    const riders = riderIds(level);
    set = new Set(level.stations.filter((s) => !riders.has(s.id)).map((s) => key(s.pos)));
    blockedCache.set(level, set);
  }
  return set;
}

/**
 * Whether a tile is inside the truck and free of stations.
 * @param level - level definition
 * @param v - tile
 * @param tick - when given, moving obstacles (carts, cats) at that tick block their tiles too
 * @returns true if a chef can stand there
 */
export function isWalkable(level: LevelDef, v: Vec, tick?: number): boolean {
  if (!(v.x >= 0 && v.y >= 0 && v.x < level.cols && v.y < level.rows) || blockedTiles(level).has(key(v))) return false;
  return tick === undefined || !isMoverTile(level, v, tick);
}

/** Ticks a chef needs for one tile at walking speed (the look-ahead's unit of time). */
const TICKS_PER_TILE = TICKS_PER_SEC / CHEF_SPEED;

/**
 * Walkable tiles next to a station, where a chef must stand to use it.
 * @param level - level definition
 * @param station - the station
 * @param tick - when given, the station is where its mover has it at that tick, and movers block tiles
 * @returns up to four tiles
 */
export function approachTiles(level: LevelDef, station: StationDef, tick?: number): Vec[] {
  const at = tick === undefined ? station.pos : stationPos(level, station, tick);
  return NEIGHBOURS.map((d) => ({ x: at.x + d.x, y: at.y + d.y })).filter((v) => isWalkable(level, v, tick));
}

/**
 * Breadth-first search to the nearest of several goal tiles.
 * Neighbour order is fixed so ties always resolve the same way (determinism).
 * @param level - level definition
 * @param from - start tile
 * @param goals - acceptable end tiles
 * @param tick - when given, tiles a mover will stand on by the time the chef gets there are avoided
 *   (the planner looks a few tiles ahead, at walking speed)
 * @returns tiles to walk, excluding the start; empty if already there; null if unreachable
 */
export function findPath(level: LevelDef, from: Vec, goals: Vec[], tick?: number): Vec[] | null {
  const goalKeys = new Set(goals.map(key));
  if (goalKeys.has(key(from))) return [];
  const prev = new Map<string, Vec | null>([[key(from), null]]);
  const queue: Vec[] = [from];
  const depth = new Map<string, number>([[key(from), 0]]);
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]!;
    for (const d of NEIGHBOURS) {
      const next = { x: cur.x + d.x, y: cur.y + d.y };
      const k = key(next);
      if (prev.has(k)) continue;
      const d1 = depth.get(key(cur))! + 1;
      // Look ahead: judge the tile at the tick the chef would arrive, up to a few tiles out.
      const arrive = tick === undefined ? undefined : tick + Math.round(Math.min(d1, MOVER_LOOKAHEAD_TILES) * TICKS_PER_TILE);
      if (!isWalkable(level, next, arrive)) continue;
      prev.set(k, cur);
      depth.set(k, d1);
      if (goalKeys.has(k)) {
        // Walk the parent links back to the start, then flip into walking order.
        const path: Vec[] = [];
        for (let at: Vec | null | undefined = next; at && key(at) !== key(from); at = prev.get(key(at))) {
          path.push(at);
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return null;
}

/**
 * Whether a chef standing on `pos` can use `station` without walking.
 * @param pos - chef tile
 * @param station - the station
 * @param at - the station's tile when it rides a mover (see `stationPos`); defaults to its own
 * @returns true if edge-adjacent
 */
export function isAdjacent(pos: Vec, station: StationDef, at: Vec = station.pos): boolean {
  return Math.abs(pos.x - at.x) + Math.abs(pos.y - at.y) === 1;
}
