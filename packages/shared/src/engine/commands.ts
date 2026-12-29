import { DASH_COOLDOWN_SEC, CHEF_SPEED, DASH_SPEED_MULT, MAX_QUEUE, TICKS_PER_SEC } from './constants.js';
import type { LevelDef } from '../content/types.js';
import { approachTiles, findPath, isAdjacent, isWalkable } from './grid.js';
import { interact } from './interact.js';
import { isMoverTile, stationPos, stationUsable } from './movers.js';
import type { Action, BlockReason, ChefState, Command, GameEvent, GameState } from './types.js';
import { blockReason } from './util.js';

/**
 * Turn one player intent into a queued action.
 * @param s - working copy of the state
 * @param level - level definition
 * @param command - the intent
 * @param events - event sink
 */
export function applyCommand(s: GameState, level: LevelDef, command: Command, events: GameEvent[]): void {
  const chef = s.chefs[command.chef];
  if (!chef) return;
  const block = (reason: BlockReason): void => blockReason(events, chef, reason);

  switch (command.type) {
    case 'tapStation':
      if (!level.stations.some((st) => st.id === command.stationId)) return block('invalid');
      if (chef.queue.length >= MAX_QUEUE) return block('queueFull');
      chef.queue.push({ kind: 'station', stationId: command.stationId });
      return;
    case 'tapFloor': {
      const to = { x: Math.round(command.to.x), y: Math.round(command.to.y) };
      if (!isWalkable(level, to, s.tick)) return block('invalid');
      if (chef.queue.length >= MAX_QUEUE) return block('queueFull');
      chef.queue.push({ kind: 'move', to });
      return;
    }
    case 'dash': {
      const to = { x: Math.round(command.to.x), y: Math.round(command.to.y) };
      if (!isWalkable(level, to, s.tick)) return block('invalid');
      // A double-tap arrives as a walk (first tap) then a dash (second tap) to the same tile:
      // upgrade that walk instead of queueing a second trip.
      const last = chef.queue.at(-1);
      if (last?.kind === 'move' && last.to.x === to.x && last.to.y === to.y) {
        last.dash = true;
        // Already walking it: the dash starts now.
        if (chef.queue.length === 1 && chef.path.length > 0) startDash(chef, last, events);
        return;
      }
      if (chef.queue.length >= MAX_QUEUE) return block('queueFull');
      chef.queue.push({ kind: 'move', to, dash: true });
      return;
    }
    case 'clearQueue':
      chef.queue = [];
      // Finish the step in progress so the chef always stops on a tile centre.
      chef.path = chef.path.slice(0, 1);
      return;
  }
}

/**
 * Move a chef along their path, or start/complete the next queued action.
 * Actions only start when the chef is on a tile centre, which keeps interactions deterministic.
 * @param s - working copy of the state
 * @param level - level definition
 * @param chef - the chef to update
 * @param events - event sink
 */
export function updateChef(s: GameState, level: LevelDef, chef: ChefState, events: GameEvent[]): void {
  if (chef.dashCooldownTicks > 0) chef.dashCooldownTicks -= 1;
  if (chef.path.length > 0) {
    // Spend this tick's whole movement budget, carrying what is left past each tile centre into
    // the next tile. Without the carry, every tile wastes part of a tick and fast moves (dash)
    // lose most of their speed.
    let budget = (CHEF_SPEED * (chef.dashing ? DASH_SPEED_MULT : 1)) / TICKS_PER_SEC;
    while (budget > 0 && chef.path.length > 0) {
      const next = chef.path[0]!;
      // About to leave a tile centre for a tile a mover will be on: stop and replan next tick
      // (the planner then routes around it, or the chef waits for it to pass).
      if (level.movers && Number.isInteger(chef.pos.x) && Number.isInteger(chef.pos.y) && isMoverTile(level, next, s.tick + 1)) {
        chef.path = [];
        break;
      }
      const dx = next.x - chef.pos.x;
      const dy = next.y - chef.pos.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= budget) {
        chef.pos = { x: next.x, y: next.y };
        chef.path.shift();
        budget -= dist;
      } else {
        chef.pos = { x: chef.pos.x + (dx / dist) * budget, y: chef.pos.y + (dy / dist) * budget };
        budget = 0;
      }
    }
    if (chef.path.length === 0) chef.dashing = false;
    return;
  }

  const action = chef.queue[0];
  if (!action) return;
  const here = { x: Math.round(chef.pos.x), y: Math.round(chef.pos.y) };

  if (action.kind === 'move') {
    const path = findPath(level, here, [action.to], level.movers ? s.tick : undefined);
    if (!path && level.movers && findPath(level, here, [action.to])) {
      // Only a mover is in the way, and it moves on: wait a moment instead of dropping the tap.
      return;
    }
    if (!path) {
      events.push({ type: 'blocked', chef: chef.id, reason: 'unreachable' });
      chef.queue.shift();
    } else if (path.length === 0) {
      chef.queue.shift();
    } else {
      chef.path = path;
      if (action.dash) startDash(chef, action, events);
    }
    return;
  }

  const def = level.stations.find((st) => st.id === action.stationId);
  if (!def) {
    chef.queue.shift();
    return;
  }
  // A rail cart is only usable while it stands at a stop. The tap stays queued and waits, so a
  // cart never slides out from under a tap (decision 0014).
  if (!stationUsable(level, def, s.tick)) return;
  const where = level.movers ? stationPos(level, def, s.tick) : def.pos;
  if (isAdjacent(here, def, where)) {
    // Most actions finish at once; chopping keeps the chef at the board until the cut is done.
    if (interact(s, chef, def, events)) chef.queue.shift();
    return;
  }
  const tickArg = level.movers ? s.tick : undefined;
  const path = findPath(level, here, approachTiles(level, def, tickArg), tickArg);
  if (!path && level.movers && findPath(level, here, approachTiles(level, def))) return;
  if (!path) {
    events.push({ type: 'blocked', chef: chef.id, reason: 'unreachable' });
    chef.queue.shift();
  } else {
    chef.path = path;
  }
}

/**
 * Begin a dash on the move the chef is walking, if the cooldown allows. Otherwise the move
 * quietly stays a walk: a double-tap never fails, it just is not faster.
 * @param chef - the chef
 * @param action - the move being walked
 * @param events - event sink
 */
function startDash(chef: ChefState, action: Extract<Action, { kind: 'move' }>, events: GameEvent[]): void {
  action.dash = false;
  if (chef.dashCooldownTicks > 0) return;
  chef.dashing = true;
  chef.dashCooldownTicks = Math.round(DASH_COOLDOWN_SEC * TICKS_PER_SEC);
  events.push({ type: 'dashed', chef: chef.id });
}
