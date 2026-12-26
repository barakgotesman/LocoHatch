import type { LevelDef, StationDef, Vec } from '../content/types.js';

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
    set = new Set(level.stations.map((s) => key(s.pos)));
    blockedCache.set(level, set);
  }
  return set;
}

/**
 * Whether a tile is inside the truck and free of stations.
 * @param level - level definition
 * @param v - tile
 * @returns true if a chef can stand there
 */
export function isWalkable(level: LevelDef, v: Vec): boolean {
  return v.x >= 0 && v.y >= 0 && v.x < level.cols && v.y < level.rows && !blockedTiles(level).has(key(v));
}

/**
 * Walkable tiles next to a station, where a chef must stand to use it.
 * @param level - level definition
 * @param station - the station
 * @returns up to four tiles
 */
export function approachTiles(level: LevelDef, station: StationDef): Vec[] {
  return NEIGHBOURS.map((d) => ({ x: station.pos.x + d.x, y: station.pos.y + d.y })).filter((v) =>
    isWalkable(level, v),
  );
}

/**
 * Breadth-first search to the nearest of several goal tiles.
 * Neighbour order is fixed so ties always resolve the same way (determinism).
 * @param level - level definition
 * @param from - start tile
 * @param goals - acceptable end tiles
 * @returns tiles to walk, excluding the start; empty if already there; null if unreachable
 */
export function findPath(level: LevelDef, from: Vec, goals: Vec[]): Vec[] | null {
  const goalKeys = new Set(goals.map(key));
  if (goalKeys.has(key(from))) return [];
  const prev = new Map<string, Vec | null>([[key(from), null]]);
  const queue: Vec[] = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]!;
    for (const d of NEIGHBOURS) {
      const next = { x: cur.x + d.x, y: cur.y + d.y };
      const k = key(next);
      if (prev.has(k) || !isWalkable(level, next)) continue;
      prev.set(k, cur);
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
 * @returns true if edge-adjacent
 */
export function isAdjacent(pos: Vec, station: StationDef): boolean {
  return Math.abs(pos.x - station.pos.x) + Math.abs(pos.y - station.pos.y) === 1;
}
