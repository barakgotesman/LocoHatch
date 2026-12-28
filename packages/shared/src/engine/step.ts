import { cookOf, getIngredient } from '../content/ingredients.js';
import { getLevel } from '../content/levels.js';
import { getRecipe } from '../content/recipes.js';
import { SCORING } from '../content/scoring.js';
import { SINK } from '../content/sink.js';
import { MACHINES, isMachineKind, isSubMultiset, matchesInputs } from '../content/machines.js';
import type { MachineRecipe } from '../content/machines.js';
import type { LevelDef, MachineStationKind, SliceDef, StationDef, Vec } from '../content/types.js';
import { CHEF_SPEED, DASH_COOLDOWN_SEC, DASH_SPEED_MULT, MAX_PLATE_ITEMS, MAX_QUEUE, TICKS_PER_SEC } from './constants.js';
import { approachTiles, findPath, isAdjacent, isWalkable } from './grid.js';
import { isMoverTile, moverEvents, stationPos, stationUsable } from './movers.js';
import { isHeatKind, updateFire, useExtinguisher } from './fire.js';
import { completeStep, isReady, nextStep } from './prep.js';
import { nextFloat, nextInt } from './rng.js';
import { AWARDS } from '../content/awards.js';
import { WAVE_WARNING_SEC, nextWaveArrival, waveWarningAt } from '../content/waves.js';
import { comboFinishBonus } from '../content/combos.js';
import { canAddLayer } from './layers.js';
import { comboPartIndex, isWellDone, rollCombo, rollModifier, ticketAccepts, ticketPatienceTicks, ticketValue } from './tickets.js';
import { computeAwards, starsFor } from './results.js';
import { updateTruck } from './truck.js';
import { interactFuse, isPowerCut, updatePower } from './power.js';
import { customerBonusTip, pickCustomer, recordCustomerLeft, recordCustomerServed } from './regulars.js';
import type {
  Action,
  BlockReason,
  ChefState,
  Command,
  GameEvent,
  GameState,
  IngredientItem,
  StationState,
  StepResult,
  Ticket,
} from './types.js';

/**
 * Deep copy of plain JSON state. The engine clones then mutates the copy, so callers'
 * states are never touched and replays stay trivially correct.
 * @param value - any JSON-serializable value
 * @returns an independent copy
 */
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Advance the game by exactly one tick (TICK_MS). The only function that changes game state.
 * @param state - current state; never mutated
 * @param commands - player intents received since the last tick
 * @returns the next state and the events that happened during this tick
 */
export function step(state: GameState, commands: readonly Command[]): StepResult {
  const s = clone(state);
  const events: GameEvent[] = [];
  if (s.phase === 'finished') return { state: s, events };

  const level = getLevel(s.levelId);
  for (const command of commands) applyCommand(s, level, command, events);
  for (const chef of s.chefs) updateChef(s, level, chef, events);
  updatePower(s, level, events);
  updateHeat(s, level, events);
  updateFire(s, level, events);
  updateTruck(s, level, events);
  updateMachines(s, level, events);
  updateTickets(s, level, events);
  updateMovers(s, level, events);
  tally(s, events);

  s.tick += 1;
  if (s.tick >= level.durationSec * TICKS_PER_SEC) {
    s.phase = 'finished';
    events.push({ type: 'levelEnd', score: s.score, stars: starsFor(level, s.score), awards: computeAwards(s.chefStats, AWARDS) });
  }
  return { state: s, events };
}

/**
 * Moving obstacles, after everything else moved. Emits the cart cues for the tick the state is
 * about to reach, and moves any chef a mover has just arrived on to the nearest free tile, with
 * no penalty (the walk resumes on the next tick). Positions come from the tick alone.
 * @param s - working copy of the state (its tick is not yet incremented)
 * @param level - level definition
 * @param events - event sink
 */
function updateMovers(s: GameState, level: LevelDef, events: GameEvent[]): void {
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
function nearestFreeTile(level: LevelDef, from: Vec, tick: number): Vec | null {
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

/**
 * Update the award tallies from this tick's events. Runs after all rules, reads events only, and
 * never changes anything the rules look at. Events arrive in the order they happened, so a chef
 * leaving a plate on a counter and a teammate lifting it in the same tick still counts as a pass.
 * @param s - working copy of the state
 * @param events - this tick's events
 */
function tally(s: GameState, events: readonly GameEvent[]): void {
  for (const e of events) {
    switch (e.type) {
      case 'plated': {
        const mine = s.chefStats[e.chef];
        if (mine) mine.plated += 1;
        // An ingredient added from a counter leaves nothing behind to pass on.
        delete s.placedBy[e.stationId];
        break;
      }
      case 'placed':
        s.placedBy[e.stationId] = e.chef;
        break;
      case 'took': {
        const from = s.placedBy[e.stationId];
        if (from !== undefined) {
          const giver = s.chefStats[from];
          if (from !== e.chef && giver) giver.passed += 1;
          delete s.placedBy[e.stationId];
        }
        break;
      }
      case 'trashed': {
        const mine = s.chefStats[e.chef];
        if (mine && e.burnt) mine.burntTrashed += 1;
        break;
      }
      case 'extinguished': {
        const mine = s.chefStats[e.chef];
        if (mine) mine.fires = (mine.fires ?? 0) + 1;
        break;
      }
      case 'served': {
        const mine = s.chefStats[e.chef];
        if (mine) {
          mine.served += 1;
          mine.perfect += e.perfect;
        }
        break;
      }
    }
  }
}

/**
 * Turn one player intent into a queued action.
 * @param s - working copy of the state
 * @param level - level definition
 * @param command - the intent
 * @param events - event sink
 */
function applyCommand(s: GameState, level: LevelDef, command: Command, events: GameEvent[]): void {
  const chef = s.chefs[command.chef];
  if (!chef) return;
  const block = (reason: BlockReason): void => {
    events.push({ type: 'blocked', chef: chef.id, reason });
  };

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
function updateChef(s: GameState, level: LevelDef, chef: ChefState, events: GameEvent[]): void {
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

/**
 * Ordered assembly gate: whether an ingredient may go on top of a plate now. On a refusal it emits
 * `blocked: invalid` (so the existing shake and sound play) plus `layerRejected` for a clear cue.
 * Levels without an ordered dish always say yes.
 * @param s - working copy of the state
 * @param chef - the acting chef
 * @param stationId - where the ingredient comes from
 * @param plate - the plate's current layers
 * @param item - the ingredient about to be added
 * @param events - event sink
 * @returns true when the plate may take it
 */
function layerOk(
  s: GameState,
  chef: ChefState,
  stationId: string,
  plate: readonly IngredientItem[],
  item: IngredientItem,
  events: GameEvent[],
): boolean {
  if (canAddLayer(getLevel(s.levelId), plate, item.id)) return true;
  events.push({ type: 'blocked', chef: chef.id, reason: 'invalid' });
  events.push({ type: 'layerRejected', chef: chef.id, stationId, ingredient: item.id });
  return false;
}

/**
 * Whether an ingredient may go on a plate: every preparation step done, never burnt.
 * @param item - the ingredient
 * @returns true if plateable
 */
function isPlateable(item: IngredientItem): boolean {
  return isReady(item);
}

/**
 * Whether an ingredient's next preparation step is cutting it on a board.
 * @param item - the ingredient
 * @returns true if it still has to be chopped
 */
function needsChop(item: IngredientItem): boolean {
  return nextStep(item)?.kind === 'chop';
}

/**
 * Whether a ready ingredient can still be cut into something else (a baked pizza into slices).
 * Optional: it is plateable as it is, so a chef who plates it straight from the board serves it whole.
 * @param item - the ingredient
 * @returns the cut it offers, or null
 */
function sliceOf(item: IngredientItem): SliceDef | null {
  if (!isReady(item)) return null;
  return getIngredient(item.id).slice ?? null;
}

/**
 * Do the "obvious action" for the station a chef is standing next to.
 * @param s - working copy of the state
 * @param chef - the acting chef
 * @param def - the station
 * @param events - event sink
 * @returns true when the action is over; false keeps it at the head of the queue (chopping)
 */
function interact(s: GameState, chef: ChefState, def: StationDef, events: GameEvent[]): boolean {
  const st = s.stations[def.id];
  if (!st) return true;
  // A station on fire cannot be used until the extinguisher puts it out.
  if (st.fire !== undefined) {
    events.push({ type: 'blocked', chef: chef.id, reason: 'onFire' });
    return true;
  }
  // A board can keep the chef busy; every other station acts once.
  if (def.kind === 'board') return interactBoard(s, chef, def, st, events);
  // The sink keeps the chef at work too: washing only advances while they stand there.
  if (def.kind === 'sink') return interactSink(s, chef, def, st, events);
  // The fuse box keeps the chef at it until the reset is done.
  if (def.kind === 'fuseBox') return interactFuse(s, getLevel(s.levelId), chef, events);
  // Machines can keep the chef at work too (attended ones).
  if (isMachineKind(def.kind)) return interactMachine(s, chef, def, st, events);
  interactOnce(s, chef, def, st, events);
  return true;
}

/**
 * The single-shot actions of every station except the board.
 * @param s - working copy of the state
 * @param chef - the acting chef
 * @param def - the station
 * @param st - its runtime state
 * @param events - event sink
 */
function interactOnce(s: GameState, chef: ChefState, def: StationDef, st: StationState, events: GameEvent[]): void {
  const block = (reason: BlockReason): void => {
    events.push({ type: 'blocked', chef: chef.id, reason });
  };

  switch (def.kind) {
    case 'crate':
    case 'sauce': {
      const item: IngredientItem = { id: def.ingredient ?? '', cook: 'raw', perfect: false, chopped: false };
      if (!chef.held) {
        chef.held = { kind: 'ingredient', item };
        events.push({ type: 'took', chef: chef.id, stationId: def.id });
      } else if (chef.held.kind === 'plate' && isPlateable(item) && chef.held.items.length < MAX_PLATE_ITEMS) {
        // Shortcut: drop a ready-to-eat ingredient straight onto the plate in hand.
        if (!layerOk(s, chef, def.id, chef.held.items, item, events)) return;
        chef.held.items.push(item);
        events.push({ type: 'plated', chef: chef.id, stationId: def.id });
      } else {
        block('handsFull');
      }
      return;
    }
    case 'counter':
    case 'cart':
      return interactCounter(s, chef, def, st, events, block);
    case 'grill':
    case 'fryer':
    case 'toaster':
    case 'oven':
      return interactHeat(s, chef, def, st, events, block, Boolean(getLevel(s.levelId).modifiers));
    case 'plateRack':
      return interactRack(s, chef, def, events, block);
    case 'hatch':
      if (!chef.held) return block('handsEmpty');
      if (chef.held.kind !== 'plate') {
        events.push({ type: 'rejected', chef: chef.id });
        return;
      }
      return serve(s, chef, events);
    case 'trash': {
      if (!chef.held) return block('handsEmpty');
      const burnt = chef.held.kind === 'plate' ? chef.held.items.some((i) => i.cook === 'burnt') : chef.held.item.cook === 'burnt';
      // Only the food is thrown away: the plate itself goes back into circulation.
      // An empty plate was never used, so it goes back clean; a plate with food comes back dirty.
      if (chef.held.kind === 'plate') recyclePlate(s, chef.held.items.length > 0);
      chef.held = null;
      s.stats.trashed += 1;
      events.push({ type: 'trashed', chef: chef.id, burnt });
      return;
    }
    case 'generator':
    case 'fuseBox':
      // The generator is scenery; the fuse box is handled by interactFuse. Listed so the switch stays exhaustive.
      return;
    case 'extinguisher': {
      const why = useExtinguisher(s, getLevel(s.levelId), chef.id, def, st, events);
      if (why) block(why);
      return;
    }
    case 'board':
    case 'sink':
    case 'tap':
    case 'blender':
    case 'pizzaTable':
      // Handled by interactBoard / interactMachine; listed so the switch stays exhaustive.
      return;
  }
}

/**
 * Plate rack: take a plate from the shared pool, or put an empty plate in hand back. Every rack
 * of a level shares one pool, so it does not matter which rack a plate returns to.
 * @param s - working copy of the state
 * @param chef - the acting chef
 * @param def - the rack
 * @param events - event sink
 * @param block - reports a blocked action
 */
function interactRack(s: GameState, chef: ChefState, def: StationDef, events: GameEvent[], block: (reason: BlockReason) => void): void {
  const held = chef.held;
  if (!held) {
    if (s.plates <= 0) return block('noPlates');
    s.plates -= 1;
    chef.held = { kind: 'plate', items: [] };
    events.push({ type: 'took', chef: chef.id, stationId: def.id });
    return;
  }
  if (held.kind !== 'plate') return block('handsFull');
  // Food on the plate: it has to be served or trashed, never shelved.
  if (held.items.length > 0) return block('plateUsed');
  chef.held = null;
  s.plates += 1;
  events.push({ type: 'plateReturned', chef: chef.id, stationId: def.id });
}

/**
 * Put a plate that just left play (served, or thrown out) back into circulation. The one place
 * plates are recycled. On a level with `dirtyPlates`, a plate that was used comes back dirty and
 * waits at the sink (`s.dirty`) until a chef washes it; an unused plate, and every plate on a
 * level without the flag, goes straight back into the clean pool. Plates are never lost: each is
 * clean in the pool, dirty at the sink, in a hand or on a station, so a wash can always free one.
 * @param s - working copy of the state
 * @param used - true when the plate had food on it (it is dirty); false for a clean empty plate
 */
function recyclePlate(s: GameState, used: boolean): void {
  if (used && getLevel(s.levelId).dirtyPlates) s.dirty = (s.dirty ?? 0) + 1;
  else s.plates += 1;
}

/**
 * Sink: an attended wash station. An empty-handed chef taps it and stays while the wash advances
 * (walking away pauses it, tapping again resumes, exactly like chopping); when it completes one
 * dirty plate goes back into the racks clean. With nothing to wash, or with hands full, the tap is
 * refused. Only the chef's presence is needed, so a dirty plate can always be recovered.
 * @param s - working copy of the state
 * @param chef - the acting chef
 * @param def - the sink station
 * @param st - its runtime state (progress of the plate being washed)
 * @param events - event sink
 * @returns true when the action is over, false while still washing
 */
function interactSink(s: GameState, chef: ChefState, def: StationDef, st: StationState, events: GameEvent[]): boolean {
  const block = (reason: BlockReason): boolean => {
    events.push({ type: 'blocked', chef: chef.id, reason });
    return true;
  };
  if (chef.held) return block('handsFull');
  if ((s.dirty ?? 0) <= 0) {
    st.progressTicks = 0;
    return block('invalid');
  }
  if (st.progressTicks === 0) events.push({ type: 'workStarted', stationId: def.id });
  st.progressTicks += 1;
  if (st.progressTicks < Math.round(SINK.washSec * TICKS_PER_SEC)) return false;
  st.progressTicks = 0;
  s.dirty = (s.dirty ?? 0) - 1;
  s.plates += 1;
  events.push({ type: 'plateWashed', chef: chef.id, stationId: def.id });
  return true;
}

/**
 * Cutting board: drop a raw choppable ingredient and chop it, resume an unfinished cut, or take
 * (or plate) a finished one. Chopping progresses only while the chef stays here: the action
 * stays at the head of the queue, so walking away (long-press clear) pauses it and a new tap
 * on the board resumes it.
 * @param s - working copy of the state (for award tallies)
 * @param chef - the acting chef
 * @param def - the board
 * @param st - its runtime state
 * @param events - event sink
 * @returns true when the action is over, false while still chopping
 */
function interactBoard(s: GameState, chef: ChefState, def: StationDef, st: StationState, events: GameEvent[]): boolean {
  const held = chef.held;
  const there = st.thing;
  const block = (reason: BlockReason): boolean => {
    events.push({ type: 'blocked', chef: chef.id, reason });
    return true;
  };

  if (!there) {
    if (!held) return block('handsEmpty');
    if (held.kind !== 'ingredient' || !(needsChop(held.item) || sliceOf(held.item))) return block('invalid');
    st.thing = held;
    st.progressTicks = 0;
    chef.held = null;
    events.push({ type: 'chopStarted', chef: chef.id, stationId: def.id });
    return false;
  }
  if (there.kind !== 'ingredient') return true;

  if (needsChop(there.item)) {
    // Knife work needs both hands.
    if (held) return block('handsFull');
    const chopTicks = Math.round((getIngredient(there.item.id).chop?.chopSec ?? 0) * TICKS_PER_SEC);
    st.progressTicks += 1;
    if (st.progressTicks < chopTicks) return false;
    there.item.chopped = true;
    completeStep(there.item);
    events.push({ type: 'chopped', stationId: def.id });
    const mine = s.chefStats[chef.id];
    if (mine) mine.chops += 1;
    return true;
  }

  // A baked pizza lying on the board: an empty-handed tap cuts it. Plating it (below) serves it whole.
  const cut = sliceOf(there.item);
  if (cut && !held) {
    st.progressTicks += 1;
    if (st.progressTicks < Math.round(cut.chopSec * TICKS_PER_SEC)) return false;
    // The pizza keeps its bake (perfect, cooked) but is now the sliced ingredient.
    there.item = { ...there.item, id: cut.into, chopped: true };
    delete there.item.stage;
    st.progressTicks = 0;
    events.push({ type: 'chopped', stationId: def.id });
    const mine = s.chefStats[chef.id];
    if (mine) mine.chops += 1;
    return true;
  }

  if (!held) {
    chef.held = there;
    st.thing = null;
    st.progressTicks = 0;
    events.push({ type: 'took', chef: chef.id, stationId: def.id });
    return true;
  }
  if (held.kind === 'plate') {
    // A chain may still need heat after the knife work: it cannot be plated half-prepared.
    if (!isPlateable(there.item) || held.items.length >= MAX_PLATE_ITEMS) return block('cantPlate');
    if (!layerOk(s, chef, def.id, held.items, there.item, events)) return true;
    held.items.push(there.item);
    st.thing = null;
    st.progressTicks = 0;
    events.push({ type: 'plated', chef: chef.id, stationId: def.id });
    return true;
  }
  return block('handsFull');
}

/**
 * Counter: pick up, put down, or combine an ingredient with a plate.
 * @param s - working copy of the state (for the ordered-assembly check)
 * @param chef - the acting chef
 * @param def - the counter
 * @param st - its runtime state
 * @param events - event sink
 * @param block - reports a blocked action
 */
function interactCounter(
  s: GameState,
  chef: ChefState,
  def: StationDef,
  st: StationState,
  events: GameEvent[],
  block: (reason: BlockReason) => void,
): void {
  const held = chef.held;
  const there = st.thing;
  if (!held && !there) return block('handsEmpty');
  if (!held && there) {
    chef.held = there;
    st.thing = null;
    events.push({ type: 'took', chef: chef.id, stationId: def.id });
    return;
  }
  if (held && !there) {
    st.thing = held;
    chef.held = null;
    events.push({ type: 'placed', chef: chef.id, stationId: def.id });
    return;
  }
  if (!held || !there) return;
  // Both sides occupied: the only legal move is an ingredient meeting a plate.
  if (held.kind === 'plate' && there.kind === 'ingredient') {
    if (!isPlateable(there.item) || held.items.length >= MAX_PLATE_ITEMS) return block('cantPlate');
    if (!layerOk(s, chef, def.id, held.items, there.item, events)) return;
    held.items.push(there.item);
    st.thing = null;
    events.push({ type: 'plated', chef: chef.id, stationId: def.id });
  } else if (held.kind === 'ingredient' && there.kind === 'plate') {
    if (!isPlateable(held.item) || there.items.length >= MAX_PLATE_ITEMS) return block('cantPlate');
    if (!layerOk(s, chef, def.id, there.items, held.item, events)) return;
    there.items.push(held.item);
    chef.held = null;
    events.push({ type: 'plated', chef: chef.id, stationId: def.id });
  } else {
    block('handsFull');
  }
}

/**
 * Combine station (tap, blender...): load ingredients one tap at a time; once they match a recipe
 * the work starts. Attended machines only progress while the chef stands there, exactly like the
 * board (walking away pauses, tapping again resumes); unattended ones run on their own in
 * updateMachines. The result waits in the station until a chef takes it or plates it. An
 * empty-handed tap on a half-loaded machine takes the last input back, so a wrong item is never
 * stuck inside.
 * @param s - working copy of the state (for the ordered-assembly check)
 * @param chef - the acting chef
 * @param def - the machine station
 * @param st - its runtime state
 * @param events - event sink
 * @returns true when the action is over, false while an attended machine is still working
 */
function interactMachine(s: GameState, chef: ChefState, def: StationDef, st: StationState, events: GameEvent[]): boolean {
  const machine = MACHINES[def.kind as MachineStationKind];
  const block = (reason: BlockReason): boolean => {
    events.push({ type: 'blocked', chef: chef.id, reason });
    return true;
  };
  const inputs = (st.inputs ??= []);
  const held = chef.held;
  const there = st.thing;

  if (there) {
    if (there.kind !== 'ingredient') return true;
    if (!held) {
      chef.held = there;
      st.thing = null;
      events.push({ type: 'took', chef: chef.id, stationId: def.id });
      return true;
    }
    if (held.kind === 'plate') {
      // A made pizza still has to bake: it cannot be plated raw straight from the table.
      if (!isPlateable(there.item) || held.items.length >= MAX_PLATE_ITEMS) return block('cantPlate');
      if (!layerOk(s, chef, def.id, held.items, there.item, events)) return true;
      held.items.push(there.item);
      st.thing = null;
      events.push({ type: 'plated', chef: chef.id, stationId: def.id });
      return true;
    }
    return block('handsFull');
  }

  const ids = inputs.map((i) => i.id);
  const running = machine.recipes.find((r) => matchesInputs(ids, r));
  if (running) {
    if (!machine.attended) return true;
    if (held) return block('handsFull');
    st.progressTicks += 1;
    if (st.progressTicks < Math.round(running.workSec * TICKS_PER_SEC)) return false;
    finishMachine(st, running, def.id, events);
    return true;
  }

  if (!held) {
    const back = inputs.pop();
    if (!back) return block('handsEmpty');
    chef.held = { kind: 'ingredient', item: back };
    events.push({ type: 'took', chef: chef.id, stationId: def.id });
    return true;
  }
  if (held.kind !== 'ingredient' || !isReady(held.item)) return block('invalid');
  const next = [...ids, held.item.id];
  if (!machine.recipes.some((r) => isSubMultiset(next, r.inputs))) return block('invalid');
  inputs.push(held.item);
  chef.held = null;
  events.push({ type: 'placed', chef: chef.id, stationId: def.id });
  if (!machine.recipes.some((r) => matchesInputs(next, r))) return true;
  st.progressTicks = 0;
  events.push({ type: 'workStarted', stationId: def.id });
  return !machine.attended;
}

/**
 * Replace a machine's inputs with its product.
 * @param st - the machine's runtime state
 * @param recipe - what it just made
 * @param stationId - the machine
 * @param events - event sink
 */
function finishMachine(st: StationState, recipe: MachineRecipe, stationId: string, events: GameEvent[]): void {
  st.thing = { kind: 'ingredient', item: { id: recipe.output, cook: 'raw', perfect: false, chopped: false } };
  st.inputs = [];
  st.progressTicks = 0;
  events.push({ type: 'workDone', stationId });
}

/**
 * Run every unattended machine that is fully loaded. Attended machines are advanced by the chef
 * standing at them (see interactMachine).
 * @param s - working copy of the state
 * @param level - level definition
 * @param events - event sink
 */
function updateMachines(s: GameState, level: LevelDef, events: GameEvent[]): void {
  for (const def of level.stations) {
    if (!isMachineKind(def.kind)) continue;
    const machine = MACHINES[def.kind];
    const st = s.stations[def.id];
    if (machine.attended || !st || st.thing || !st.inputs) continue;
    // A brown-out stops the machine where it is; its progress is kept.
    if (isPowerCut(s, level, def.kind)) continue;
    const ids = st.inputs.map((i) => i.id);
    const running = machine.recipes.find((r) => matchesInputs(ids, r));
    if (!running) continue;
    st.progressTicks += 1;
    if (st.progressTicks >= Math.round(running.workSec * TICKS_PER_SEC)) finishMachine(st, running, def.id, events);
  }
}

/**
 * Grill or fryer: start cooking a raw item that belongs on this kind of heat, take food off, or
 * plate it directly.
 * @param s - working copy of the state (for the ordered-assembly check)
 * @param chef - the acting chef
 * @param def - the heat station
 * @param st - its runtime state
 * @param events - event sink
 * @param block - reports a blocked action
 * @param twists - true when the level has ticket twists, so well-done pulls are tracked
 */
function interactHeat(
  s: GameState,
  chef: ChefState,
  def: StationDef,
  st: StationState,
  events: GameEvent[],
  block: (reason: BlockReason) => void,
  twists: boolean,
): void {
  const held = chef.held;
  const there = st.thing;
  if (!there) {
    if (!held) return block('handsEmpty');
    // Patties go on the grill, fries in the fryer; anything else is refused.
    const next = held.kind === 'ingredient' ? nextStep(held.item) : null;
    if (held.kind !== 'ingredient' || next?.kind !== 'cook' || next.station !== def.kind || held.item.cook !== 'raw') {
      return block('invalid');
    }
    st.thing = held;
    st.progressTicks = 0;
    chef.held = null;
    events.push({ type: 'cookStarted', stationId: def.id });
    return;
  }
  if (there.kind !== 'ingredient') return;
  const pulled: IngredientItem = { ...there.item, perfect: isPerfect(there.item, st.progressTicks) };
  // Only levels with twists record this, so plain levels keep their exact item shape.
  if (twists && isWellDone(there.item, st.progressTicks)) pulled.wellDone = true;
  if (!held) {
    chef.held = { kind: 'ingredient', item: pulled };
  } else if (held.kind === 'plate') {
    if (!isPlateable(pulled) || held.items.length >= MAX_PLATE_ITEMS) return block('cantPlate');
    // A refused layer leaves the food on the heat (it keeps cooking) and the plate unchanged.
    if (!layerOk(s, chef, def.id, held.items, pulled, events)) return;
    held.items.push(pulled);
    events.push({ type: 'plated', chef: chef.id, stationId: def.id });
    st.thing = null;
    st.progressTicks = 0;
    return;
  } else {
    return block('handsFull');
  }
  st.thing = null;
  st.progressTicks = 0;
  events.push({ type: 'took', chef: chef.id, stationId: def.id });
}

/**
 * Whether food pulled now earns the perfect-timing bonus: done, but not yet past its golden window.
 * @param item - the ingredient on the heat
 * @param cookTicks - ticks it has spent on the heat
 * @returns true if inside the window
 */
function isPerfect(item: IngredientItem, cookTicks: number): boolean {
  const cook = cookOf(getIngredient(item.id));
  if (!cook || item.cook !== 'cooked') return false;
  const doneAt = Math.round(cook.cookSec * TICKS_PER_SEC);
  return cookTicks >= doneAt && cookTicks < doneAt + Math.round(cook.perfectSec * TICKS_PER_SEC);
}

/**
 * Advance every heat station by one tick and flip food to cooked, then burnt, at its thresholds.
 * Heat keeps working with nobody nearby: that is the whole point of unattended cooking.
 * @param s - working copy of the state
 * @param level - level definition
 * @param events - event sink
 */
function updateHeat(s: GameState, level: LevelDef, events: GameEvent[]): void {
  for (const def of level.stations) {
    if (!isHeatKind(def.kind)) continue;
    // A brown-out pauses the clock: nothing cooks further, nothing burns, nothing is lost.
    if (isPowerCut(s, level, def.kind)) continue;
    const st = s.stations[def.id];
    // A burning station's cooking is frozen (its food already burnt up).
    if (!st || st.fire !== undefined || !st.thing || st.thing.kind !== 'ingredient') continue;
    const cook = cookOf(getIngredient(st.thing.item.id));
    if (!cook) continue;
    st.progressTicks += 1;
    if (st.progressTicks === Math.round(cook.cookSec * TICKS_PER_SEC)) {
      st.thing.item.cook = 'cooked';
      completeStep(st.thing.item);
      events.push({ type: 'cooked', stationId: def.id });
    } else if (st.progressTicks === Math.round(cook.burnSec * TICKS_PER_SEC)) {
      st.thing.item.cook = 'burnt';
      events.push({ type: 'burnt', stationId: def.id });
    }
  }
}

/**
 * Hand the plate in a chef's hands to the oldest ticket it satisfies, and score it.
 * @param s - working copy of the state
 * @param chef - the serving chef (must hold a plate)
 * @param events - event sink
 */
function serve(s: GameState, chef: ChefState, events: GameEvent[]): void {
  const plate = chef.held;
  if (!plate || plate.kind !== 'plate') return;
  const level = getLevel(s.levelId);
  const index = s.tickets.findIndex((t) => ticketAccepts(t, plate.items));
  const ticket = s.tickets[index];
  if (!ticket) {
    events.push({ type: 'rejected', chef: chef.id });
    return;
  }

  // The streak rewards serving the oldest open ticket; anything else pays base rate and resets it.
  const inOrder = index === 0;
  const multiplier = inOrder ? Math.min(SCORING.multiplierCap, 1 + s.streak) : 1;
  const rush = s.tick >= (level.durationSec - level.rushSec) * TICKS_PER_SEC;
  const tip = Math.round(SCORING.tipMax * (ticket.remainingTicks / ticket.patienceTicks) * (rush ? 2 : 1));
  const perfect = plate.items.filter((i) => i.perfect).length;
  // Regulars and VIPs: extra tip from content tunables; 0 (and no state touched) for everyone else.
  const bonusTip = customerBonusTip(s, ticket, tip);
  // Combo ticket: each part is served on its own; the ticket closes with the last one.
  if (ticket.combo) {
    serveComboPart(s, chef, plate.items, ticket, { inOrder, multiplier, tip, perfect }, events);
    return;
  }
  const points = (ticketValue(ticket) + tip + bonusTip + perfect * SCORING.perfectBonus) * multiplier;

  s.score += points;
  s.streak = inOrder ? s.streak + 1 : 0;
  s.stats.bestStreak = Math.max(s.stats.bestStreak, s.streak);
  s.stats.served += 1;
  s.tickets.splice(index, 1);
  chef.held = null;
  recyclePlate(s, true);
  events.push({
    type: 'served',
    chef: chef.id,
    ticketId: ticket.id,
    points,
    tip: tip + bonusTip,
    perfect,
    multiplier,
    inOrder,
    ...(ticket.modifier ? { modifier: ticket.modifier } : {}),
  });
  recordCustomerServed(s, ticket, bonusTip, events);
}

/**
 * Serve one plate against a combo ticket. Every part pays its own recipe value and perfect bonus
 * at the current streak multiplier; the tip and the finish bonus are paid with the LAST part.
 * Streak: an out-of-order serve (any part) resets it, as for any ticket; it only grows when the
 * combo is finished in order. If the customer walks out half way, points already paid stay, the
 * ticket counts as one expired customer and the streak resets (the usual walk-out rule).
 * @param s - working copy of the state
 * @param chef - the serving chef, holding the plate
 * @param items - what is on the plate
 * @param ticket - the combo ticket (an element of `s.tickets`)
 * @param ctx - values already worked out by `serve`
 * @param events - event sink
 */
function serveComboPart(
  s: GameState,
  chef: ChefState,
  items: readonly IngredientItem[],
  ticket: Ticket,
  ctx: { inOrder: boolean; multiplier: number; tip: number; perfect: number },
  events: GameEvent[],
): void {
  const combo = ticket.combo!;
  const part = comboPartIndex(ticket, items);
  combo.done[part] = true;
  const remaining = combo.done.filter((d) => !d).length;
  const finished = remaining === 0;
  const own = getRecipe(combo.recipes[part]!).value + ctx.perfect * SCORING.perfectBonus;
  const points = (finished ? own + ctx.tip + comboFinishBonus(combo.recipes.length) : own) * ctx.multiplier;
  s.score += points;
  if (!ctx.inOrder) s.streak = 0;
  else if (finished) s.streak += 1;
  s.stats.bestStreak = Math.max(s.stats.bestStreak, s.streak);
  chef.held = null;
  recyclePlate(s, true);
  if (!finished) {
    events.push({ type: 'comboPart', chef: chef.id, ticketId: ticket.id, part, recipeId: combo.recipes[part]!, points, remaining });
    return;
  }
  s.stats.served += 1;
  s.tickets.splice(s.tickets.indexOf(ticket), 1);
  events.push({
    type: 'served',
    chef: chef.id,
    ticketId: ticket.id,
    points,
    tip: ctx.tip,
    perfect: ctx.perfect,
    multiplier: ctx.multiplier,
    inOrder: ctx.inOrder,
    parts: combo.recipes.length,
  });
}

/**
 * Run customer patience down, drop customers who gave up, and spawn new orders.
 * @param s - working copy of the state
 * @param level - level definition
 * @param events - event sink
 */
function updateTickets(s: GameState, level: LevelDef, events: GameEvent[]): void {
  for (const ticket of s.tickets) ticket.remainingTicks -= 1;
  const left = s.tickets.filter((t) => t.remainingTicks > 0);
  for (const gone of s.tickets.filter((t) => t.remainingTicks <= 0)) {
    s.streak = 0;
    s.stats.expired += 1;
    events.push({ type: 'ticketExpired', ticketId: gone.id });
    recordCustomerLeft(gone, events);
  }
  s.tickets = left;

  // Wave levels only: a short warning before a burst. No RNG, no state; the clients cue on it.
  const waved = (level.waves?.length ?? 0) > 0;
  if (waved) {
    const incoming = waveWarningAt(level, s.tick);
    if (incoming >= 0) events.push({ type: 'waveIncoming', wave: incoming, inSec: WAVE_WARNING_SEC });
  }

  if (s.tick < s.nextSpawnTick) {
    // Never leave the player staring at an empty rail for long: pull the next order closer.
    // (Not in a wave level: its calm gap is the point.)
    if (!waved && s.tickets.length === 0 && s.nextSpawnTick - s.tick > 3 * TICKS_PER_SEC) {
      s.nextSpawnTick = s.tick + 3 * TICKS_PER_SEC;
    }
    return;
  }
  if (s.tickets.length >= level.maxOpenTickets) {
    s.nextSpawnTick = s.tick + TICKS_PER_SEC;
    return;
  }

  const randomRecipeId = level.recipes[nextInt(s, level.recipes.length)] ?? '';
  // Regulars and VIPs: null (and no RNG drawn) unless the level enables them.
  const pick = pickCustomer(s, level);
  const recipeId = pick?.recipeId ?? randomRecipeId;
  // Only levels with a modifier config draw extra random numbers; plain levels keep their stream.
  // A regular's or VIP's ticket is never twisted: a regular's favourite stays their exact order.
  // Combos (levels with a `combos` block only) roll first; a combo ticket is never twisted.
  const comboRecipes = !pick && level.combos ? rollCombo(s, level, s.tickets) : undefined;
  const modifier = !pick && !comboRecipes && level.modifiers ? rollModifier(s, level, s.tickets, getRecipe(recipeId)) : undefined;
  const patienceTicks = Math.round(ticketPatienceTicks(level, modifier, comboRecipes?.length) * (pick?.patienceMult ?? 1));
  const ticket: Ticket = {
    id: s.nextTicketId,
    recipeId: comboRecipes?.[0] ?? recipeId,
    patienceTicks,
    remainingTicks: patienceTicks,
    ...(pick ? { customer: pick.customer } : {}),
  };
  if (modifier) ticket.modifier = modifier;
  if (comboRecipes) ticket.combo = { recipes: comboRecipes, done: comboRecipes.map(() => false) };
  s.nextTicketId += 1;
  s.tickets.push(ticket);
  events.push({ type: 'ticketNew', ticketId: ticket.id, ...(modifier ? { modifier } : {}), ...(comboRecipes ? { combo: comboRecipes } : {}) });
  if (pick) {
    events.push({ type: 'customerArrived', ticketId: ticket.id, personaId: pick.customer.personaId, kind: pick.customer.kind });
  }

  if (waved) {
    // Wave levels: the schedule is fixed data, no jitter and no extra random numbers.
    s.nextSpawnTick = nextWaveArrival(level, s.tick);
    return;
  }
  const rush = s.tick >= (level.durationSec - level.rushSec) * TICKS_PER_SEC;
  const interval = rush ? level.rushSpawnIntervalSec : level.spawnIntervalSec;
  // +-20% jitter so orders do not arrive on a metronome.
  s.nextSpawnTick = s.tick + Math.round(interval * TICKS_PER_SEC * (0.8 + 0.4 * nextFloat(s)));
}
