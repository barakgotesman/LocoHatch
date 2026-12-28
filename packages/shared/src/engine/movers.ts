import type { LevelDef, MoverDef, StationDef, Vec } from '../content/types.js';
import { MOVER_WARN_TICKS } from '../content/movers.js';
import type { GameEvent } from './types.js';

/**
 * Moving obstacles (decision 0014). Everything here is a PURE FUNCTION OF THE TICK and the level
 * data: no state, no RNG. A server and a client that agree on the tick agree on every mover, and a
 * replay reproduces them for free.
 */

/** Where a mover is at one tick. */
export interface MoverPose {
  /** Continuous position in tile units (for drawing). */
  x: number;
  y: number;
  /** True while standing at a stop (a rider station is only usable then). */
  dwelling: boolean;
  /** Index into `path` of the stop it stands at, or -1 while travelling. */
  stop: number;
  /** Ticks until it leaves (dwelling) or arrives (travelling). */
  ticksLeft: number;
  /** Stop it is heading for (while travelling) or will head for next (while dwelling). */
  nextStop: number;
  /** Floor tiles it blocks right now: its own tile, plus the next one while it travels. */
  tiles: Vec[];
}

const poseCache = new WeakMap<MoverDef, MoverPose[]>();

/**
 * Stop indices in the order a mover visits them (one entry per leg).
 * @param def - the mover
 * @returns stop indices; the leg `i` goes from `seq[i]` to `seq[(i + 1) % seq.length]`
 */
function stopSequence(def: MoverDef): number[] {
  const n = def.path.length;
  const seq = Array.from({ length: n }, (_, i) => i);
  if (def.pingPong) for (let i = n - 2; i >= 1; i--) seq.push(i);
  return seq;
}

/**
 * Ticks of one full cycle of a mover: after this many ticks it is exactly where it began.
 * @param def - the mover
 * @returns cycle length in ticks
 */
export function moverCycleTicks(def: MoverDef): number {
  return stopSequence(def).length * (def.dwellTicks + def.travelTicks);
}

/**
 * Compute a pose from scratch (the cache wraps this).
 * @param def - the mover
 * @param within - tick inside the cycle, 0 to cycle - 1
 * @returns the pose
 */
function computePose(def: MoverDef, within: number): MoverPose {
  const seq = stopSequence(def);
  const legTicks = def.dwellTicks + def.travelTicks;
  const leg = Math.floor(within / legTicks);
  const t = within - leg * legTicks;
  const from = seq[leg]!;
  const to = seq[(leg + 1) % seq.length]!;
  const a = def.path[from]!;
  const b = def.path[to]!;
  if (t < def.dwellTicks) {
    return { x: a.x, y: a.y, dwelling: true, stop: from, ticksLeft: def.dwellTicks - t, nextStop: to, tiles: [{ x: a.x, y: a.y }] };
  }
  const p = (t - def.dwellTicks) / def.travelTicks;
  const dist = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
  const dx = Math.sign(b.x - a.x);
  const dy = Math.sign(b.y - a.y);
  // The mover covers the tile it is on and the one it is entering, so a lane is never "half open".
  const k = Math.min(Math.floor(dist * p), dist);
  const k2 = Math.min(k + 1, dist);
  const tiles: Vec[] = [{ x: a.x + dx * k, y: a.y + dy * k }];
  if (k2 !== k) tiles.push({ x: a.x + dx * k2, y: a.y + dy * k2 });
  return {
    x: a.x + (b.x - a.x) * p,
    y: a.y + (b.y - a.y) * p,
    dwelling: false,
    stop: -1,
    ticksLeft: legTicks - t,
    nextStop: to,
    tiles,
  };
}

/**
 * Where a mover is at a tick.
 * @param def - the mover
 * @param tick - game tick
 * @returns its pose (shared object: do not mutate)
 */
export function moverPose(def: MoverDef, tick: number): MoverPose {
  let table = poseCache.get(def);
  if (!table) {
    // The whole cycle is small (a few hundred ticks), so tabulate it once per mover.
    const cycle = moverCycleTicks(def);
    table = Array.from({ length: cycle }, (_, i) => computePose(def, i));
    poseCache.set(def, table);
  }
  const cycle = table.length;
  return table[(((tick + def.phase) % cycle) + cycle) % cycle]!;
}

/**
 * Whether any mover stands on a tile at a tick.
 * @param level - level definition
 * @param v - tile
 * @param tick - game tick
 * @returns true if a mover blocks the tile
 */
export function isMoverTile(level: LevelDef, v: Vec, tick: number): boolean {
  const movers = level.movers;
  if (!movers) return false;
  for (const m of movers) {
    for (const t of moverPose(m, tick).tiles) if (t.x === v.x && t.y === v.y) return true;
  }
  return false;
}

/**
 * The mover a station rides, if any.
 * @param level - level definition
 * @param stationId - station id
 * @returns the mover, or undefined for an ordinary station
 */
export function riderMover(level: LevelDef, stationId: string): MoverDef | undefined {
  return level.movers?.find((m) => m.rider === stationId);
}

/**
 * Where a station is at a tick: its fixed tile, or its mover's tile (the tile it is leaving
 * while it travels; it is not tappable then anyway).
 * @param level - level definition
 * @param def - the station
 * @param tick - game tick
 * @returns the tile
 */
export function stationPos(level: LevelDef, def: StationDef, tick: number): Vec {
  const m = riderMover(level, def.id);
  if (!m) return def.pos;
  const t = moverPose(m, tick).tiles[0]!;
  return { x: t.x, y: t.y };
}

/**
 * Whether a station may be used at a tick. Ordinary stations always can; a rider only while its
 * mover dwells at a stop (the cart never moves out from under a tap).
 * @param level - level definition
 * @param def - the station
 * @param tick - game tick
 * @returns true if usable now
 */
export function stationUsable(level: LevelDef, def: StationDef, tick: number): boolean {
  const m = riderMover(level, def.id);
  return !m || moverPose(m, tick).dwelling;
}

/**
 * Ids of the stations that ride a mover (they are not part of the static blocked tiles).
 * @param level - level definition
 * @returns set of station ids
 */
export function riderIds(level: LevelDef): Set<string> {
  return new Set((level.movers ?? []).flatMap((m) => (m.rider ? [m.rider] : [])));
}

/**
 * Cues for the tick a state has just reached: a cart about to leave (the warning the client turns
 * into a sound tick and a ghost preview) and a cart that just arrived at a stop. Derived from the
 * tick alone, so every host emits identical cues.
 * @param level - level definition
 * @param tick - the tick the new state is at
 * @returns events, in mover order
 */
export function moverEvents(level: LevelDef, tick: number): GameEvent[] {
  const out: GameEvent[] = [];
  for (const m of level.movers ?? []) {
    if (m.kind !== 'cart') continue;
    const pose = moverPose(m, tick);
    if (pose.dwelling && pose.ticksLeft === MOVER_WARN_TICKS) out.push({ type: 'moverWarn', moverId: m.id, to: m.path[pose.nextStop]! });
    if (pose.dwelling && pose.ticksLeft === m.dwellTicks) out.push({ type: 'moverArrived', moverId: m.id });
  }
  return out;
}
