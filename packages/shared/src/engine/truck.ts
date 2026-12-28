import { TICKS_PER_SEC } from './constants.js';
import type { LevelDef, TruckDir, Vec } from '../content/types.js';
import type { GameEvent, GameState } from './types.js';

/**
 * Moving-truck rules (levels with a `truck` block only). A scheduled turn slides loose things that
 * lie on plain counters one tile (per strength step) onto the next counter in the turn direction,
 * if that counter is free. Everything else is secure: hands, heat and machine stations, boards,
 * racks. Nothing is lost, burnt or changed, and the whole thing is a no-op on every level without
 * `truck`.
 */

const DIRS: Record<TruckDir, Vec> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};

/**
 * The tick of every turn, earliest first.
 * @param level - level definition
 * @returns turns with their tick, direction and strength; empty for a level without a truck
 */
export function truckTurnTicks(level: LevelDef): { tick: number; dir: TruckDir; strength: number }[] {
  return (level.truck?.turns ?? [])
    .map((t) => ({ tick: Math.round(t.atSec * TICKS_PER_SEC), dir: t.dir, strength: Math.max(1, t.strength ?? 1) }))
    .sort((a, b) => a.tick - b.tick);
}

/**
 * The next turn at or after a tick, so the HUD can show a lean icon ahead of time.
 * @param level - level definition
 * @param tick - current tick
 * @returns the turn index, direction and ticks until it, or null when none is left
 */
export function nextTruckTurn(level: LevelDef, tick: number): { turn: number; dir: TruckDir; inTicks: number } | null {
  const turns = truckTurnTicks(level);
  const i = turns.findIndex((t) => t.tick >= tick);
  const t = turns[i];
  return t ? { turn: i, dir: t.dir, inTicks: t.tick - tick } : null;
}

/**
 * Slide loose things on counters one step in a direction. Counters are visited furthest-along
 * first so a free run lets a whole row shift together; a thing whose next tile is not a free
 * counter stays. Deterministic: the visiting order is fixed by position.
 * @param s - working copy of the state
 * @param level - level definition
 * @param dir - turn direction
 * @param slidePlates - false when plates are clipped down (they are skipped)
 * @returns how many things moved
 */
function slideOnce(s: GameState, level: LevelDef, dir: TruckDir, slidePlates: boolean): number {
  const d = DIRS[dir];
  const counters = level.stations.filter((st) => st.kind === 'counter');
  const at = new Map(counters.map((c) => [`${c.pos.x},${c.pos.y}`, c.id]));
  const along = (p: Vec): number => p.x * d.x + p.y * d.y;
  const order = [...counters].sort((a, b) => along(b.pos) - along(a.pos) || a.pos.y - b.pos.y || a.pos.x - b.pos.x);
  let moved = 0;
  for (const c of order) {
    const from = s.stations[c.id];
    if (!from?.thing || (from.thing.kind === 'plate' && !slidePlates)) continue;
    const toId = at.get(`${c.pos.x + d.x},${c.pos.y + d.y}`);
    const to = toId ? s.stations[toId] : undefined;
    if (!toId || !to || to.thing) continue;
    to.thing = from.thing;
    from.thing = null;
    // The "who put it there" note travels with the thing so a teammate's pickup still counts as a pass.
    const by = s.placedBy[c.id];
    if (by !== undefined) {
      s.placedBy[toId] = by;
      delete s.placedBy[c.id];
    }
    moved += 1;
  }
  return moved;
}

/**
 * Per-tick truck rules: the telegraph a few seconds ahead of each turn, then the slide itself.
 * No RNG and no extra state; the schedule is level data.
 * @param s - working copy of the state
 * @param level - level definition
 * @param events - event sink
 */
export function updateTruck(s: GameState, level: LevelDef, events: GameEvent[]): void {
  const truck = level.truck;
  if (!truck) return;
  const warn = Math.round(truck.warnSec * TICKS_PER_SEC);
  truckTurnTicks(level).forEach((t, turn) => {
    if (s.tick === t.tick - warn) events.push({ type: 'turnIncoming', turn, dir: t.dir, inSec: truck.warnSec });
    if (s.tick !== t.tick) return;
    let slid = 0;
    for (let i = 0; i < t.strength; i++) slid += slideOnce(s, level, t.dir, !truck.plateClips);
    events.push({ type: 'truckTurned', turn, dir: t.dir, slid });
  });
}
