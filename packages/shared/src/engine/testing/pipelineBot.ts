import { cookOf, getIngredient, slicedFrom, stepsOf } from '../../content/ingredients.js';
import { getModifier } from '../../content/modifiers.js';
import { getLevel } from '../../content/levels.js';
import { MACHINES, isMachineKind, isSubMultiset, matchesInputs, producerOf } from '../../content/machines.js';
import { getRecipe } from '../../content/recipes.js';
import type { LevelDef, StationDef } from '../../content/types.js';
import { TICKS_PER_SEC } from '../constants.js';
import { createGame } from '../init.js';
import { approachTiles, isAdjacent } from '../grid.js';
import { isReady, nextStep } from '../prep.js';
import { step } from '../step.js';
import { nextRecipeId, requiredItems } from '../tickets.js';
import type { ChefState, Command, GameState, IngredientItem, Ticket } from '../types.js';

/**
 * Test-only PIPELINED scripted player. Where the one-dish bot (bot.ts) cooks a single dish from
 * start to finish, this one keeps several dishes in flight the way a good human does: it starts the
 * long timers first (grill, fryer, oven, blender), chops and loads machines while they run, and
 * builds a plate only when everything it needs is ready or about to be. It still has one chef and
 * sends one tap per idle moment (when the queue is empty), so it never acts faster than a human
 * could: it cheats on nothing, it only wastes less time.
 *
 * It is a pure function of the state (no memory between calls), so a run is reproducible. The
 * one-dish bot stays as the floor ("a beginner can pass"); this is the ceiling the levels are
 * tuned against. Not exported from the package.
 */

/** Tunables of the pipelined player. Test-only, so they live here rather than in content/. */
export const PIPELINE = {
  /** How many open tickets (oldest first) the bot prepares food for at once. */
  lookahead: 3,
  /** How many open tickets (oldest first) it may START heat items for ahead of time. */
  heatAhead: 3,
  /** How many open tickets (oldest first) it may start machine chains (pizza, shakes, lemonade) for ahead of time. */
  chainAhead: 1,
  /** A plate is fetched when every missing item will be ready within this many seconds. */
  assembleWithinSec: 5,
  /** Rough chef time (ticks) of one hop: walk to a station and tap it. Used only to judge burn risk. */
  hopTicks: 30,
  /** A heat item is only started when the chef should be back to pull it this many ticks before it burns. */
  burnMarginTicks: 40,
  /** A heat item is not started while the chef would only get to it after this share of its burn window has gone. */
  startLateShare: 0.5,
  /** While building a plate, wait this long for a heat item that burns sooner than the ones already done. */
  waitForNearlyDoneTicks: 12,
  /** Safety factor on the estimated work queued ahead of a heat item (walking estimates run short). */
  backlogFactor: 1.4,
} as const;

/** Rough chef time (ticks) of one hop in the level being played: set at the start of every decision. */
let hopNow: number = PIPELINE.hopTicks;
/** Average hop per level id, so the layout is only measured once. */
const HOP_CACHE = new Map<string, number>();

/**
 * Average walk-and-tap time between the stations a chef actually visits in a level.
 * @param level - the level
 * @returns ticks
 */
function levelHop(level: LevelDef): number {
  const cached = HOP_CACHE.get(level.id);
  if (cached !== undefined) return cached;
  const stops = level.stations.filter((d) => ['crate', 'sauce', 'board', 'plateRack', 'hatch', 'tap', 'blender', 'pizzaTable', ...HEAT_KINDS].includes(d.kind));
  let sum = 0;
  let n = 0;
  for (const a of stops) {
    for (const b of stops) {
      if (a === b) continue;
      sum += Math.abs(a.pos.x - b.pos.x) + Math.abs(a.pos.y - b.pos.y);
      n += 1;
    }
  }
  // 4 tiles a second is 5 ticks a tile; one more tick for the tap itself.
  const hop = n === 0 ? PIPELINE.hopTicks : Math.round((sum / n) * 5) + 1;
  HOP_CACHE.set(level.id, hop);
  return hop;
}

/** Station kinds that cook unattended. */
const HEAT_KINDS: readonly StationDef['kind'][] = ['grill', 'fryer', 'toaster', 'oven'];

/** Where a wanted item stands right now. */
type Loc =
  /** Nothing to prepare: plated straight from a dispenser. */
  | { kind: 'plain' }
  /** Done, or done by itself after `eta` ticks, at `def`: plated by tapping that station. */
  | { kind: 'ready'; def: StationDef; eta: number }
  /** Needs the chef (chop, carry to the oven, finish a machine). `tap` is null while nothing can be done yet. */
  | { kind: 'chef'; def: StationDef; tap: Command[] | null; cost?: number }
  /** Not started. `start` is the first tap, or null while the station it needs is busy. */
  | { kind: 'none'; start: Command[] | null; longTimer: boolean };

/** A wanted item of one ticket with its status. */
interface Need {
  id: string;
  loc: Loc;
  /** True when this ingredient must be pulled in the well-done window. */
  wellDone: boolean;
}

/** Everything the bot works out about one open ticket. */
interface TicketPlan {
  ticket: Ticket;
  /** Index in the rail (0 = oldest). */
  index: number;
  /** Layers bottom first when the dish is ordered, otherwise null. */
  order: readonly string[] | null;
  /** True when what the plate in hand holds can still become this ticket's dish. */
  compatible: boolean;
  /** Items still missing from the plate (everything when the hands hold no plate). */
  needs: Need[];
}

/** Read-only view of the kitchen with a claim set so two tickets never count the same food. */
interface Ctx {
  s: GameState;
  level: LevelDef;
  chef: ChefState;
  claimed: Set<string>;
}

/**
 * Station kind that cooks an ingredient.
 * @param id - ingredient id
 * @returns the heat station kind, or null when it needs no heat
 */
function heatKind(id: string): StationDef['kind'] | null {
  return cookOf(getIngredient(id))?.station ?? null;
}

/**
 * Whether an ingredient is cut on a board at some point.
 * @param id - ingredient id
 * @returns true when one of its steps is chopping
 */
function needsBoard(id: string): boolean {
  return stepsOf(getIngredient(id)).some((st) => st.kind === 'chop');
}

/**
 * The stations of one kind in the level.
 * @param c - context
 * @param kind - station kind
 * @returns the stations
 */
function ofKind(c: Ctx, kind: StationDef['kind']): StationDef[] {
  return c.level.stations.filter((d) => d.kind === kind);
}

/**
 * Walking distance proxy from the chef to a station.
 * @param c - context
 * @param def - a station
 * @returns Manhattan distance in tiles
 */
function dist(c: Ctx, def: StationDef): number {
  return Math.abs(def.pos.x - c.chef.pos.x) + Math.abs(def.pos.y - c.chef.pos.y);
}

/**
 * The station closest to the chef.
 * @param c - context
 * @param defs - candidates
 * @returns the nearest, or undefined when there are none
 */
function nearest(c: Ctx, defs: readonly StationDef[]): StationDef | undefined {
  let best: StationDef | undefined;
  for (const d of defs) if (!best || dist(c, d) < dist(c, best)) best = d;
  return best;
}

/**
 * The ingredient lying loose on a station, if any.
 * @param c - context
 * @param def - a station
 * @returns the item or null
 */
function itemAt(c: Ctx, def: StationDef): IngredientItem | null {
  const thing = c.s.stations[def.id]?.thing;
  return thing?.kind === 'ingredient' ? thing.item : null;
}

/**
 * Ingredient ids loaded into a machine so far.
 * @param c - context
 * @param def - a machine station
 * @returns ids
 */
function inputsOf(c: Ctx, def: StationDef): string[] {
  return (c.s.stations[def.id]?.inputs ?? []).map((i) => i.id);
}

/**
 * A tap on a station.
 * @param stationId - station id
 * @returns a one-command list
 */
function tap(stationId: string): Command[] {
  return [{ type: 'tapStation', chef: 0, stationId }];
}

/**
 * The crate or sauce dispenser handing out an ingredient (the nearest when several do).
 * @param c - context
 * @param id - ingredient id
 * @returns the station
 */
function dispenserOf(c: Ctx, id: string): StationDef {
  const all = [...ofKind(c, 'crate'), ...ofKind(c, 'sauce')].filter((d) => d.ingredient === id);
  return nearest(c, all)!;
}

/**
 * Stations of a kind with nothing on them and no fire, nearest first.
 * @param c - context
 * @param kind - station kind
 * @returns free stations
 */
function freeOf(c: Ctx, kind: StationDef['kind']): StationDef[] {
  const free = ofKind(c, kind).filter((d) => !c.s.stations[d.id]?.thing && c.s.stations[d.id]?.fire === undefined);
  return free.sort((a, b) => dist(c, a) - dist(c, b));
}

/**
 * How many things are already on their way to a heat station of this kind (a raw pizza on the
 * table, a machine loaded for one), so they are not counted as free room.
 * @param c - context
 * @param kind - heat station kind
 * @returns count
 */
function headingTo(c: Ctx, kind: StationDef['kind']): number {
  let n = 0;
  for (const d of c.level.stations) {
    const st = c.s.stations[d.id];
    if (!st) continue;
    if (st.thing?.kind === 'ingredient') {
      const next = nextStep(st.thing.item);
      if (next?.kind === 'cook' && next.station === kind && !HEAT_KINDS.includes(d.kind)) n += 1;
    } else if (isMachineKind(d.kind) && (st.inputs?.length ?? 0) > 0) {
      const ids = inputsOf(c, d);
      if (MACHINES[d.kind].recipes.some((r) => isSubMultiset(ids, r.inputs) && cookOf(getIngredient(r.output))?.station === kind)) n += 1;
    }
  }
  return n;
}

/**
 * Remove one occurrence of each item of `have` from `want`.
 * @param want - ingredient ids needed
 * @param have - ingredients already on the plate
 * @returns ids still missing, or null if the plate holds something the dish does not want
 */
function missingItems(want: readonly string[], have: readonly IngredientItem[]): string[] | null {
  const left = [...want];
  for (const item of have) {
    const i = left.indexOf(item.id);
    if (i < 0) return null;
    left.splice(i, 1);
  }
  return left;
}

/**
 * The first tap that moves a machine-made ingredient forward by loading the machine, or null when
 * nothing can be done right now (no free machine, or the inputs are all cooking).
 * @param c - context
 * @param outId - the machine's product
 * @returns a command list, or null
 */
function feedMachine(c: Ctx, outId: string): Command[] | null {
  const prod = producerOf(outId);
  if (!prod) return null;
  const machines = ofKind(c, prod.machine.kind).filter((d) => !c.claimed.has(d.id) || (c.s.stations[d.id]?.inputs?.length ?? 0) > 0);
  const mach =
    nearest(c, machines.filter((d) => !c.s.stations[d.id]?.thing && inputsOf(c, d).length > 0 && isSubMultiset(inputsOf(c, d), prod.recipe.inputs))) ??
    nearest(c, machines.filter((d) => !c.s.stations[d.id]?.thing && inputsOf(c, d).length === 0));
  if (!mach) return null;
  const remaining = [...prod.recipe.inputs];
  for (const have of inputsOf(c, mach)) remaining.splice(remaining.indexOf(have), 1);
  for (const x of remaining) {
    const hk = heatKind(x);
    if (hk) {
      const heat = ofKind(c, hk).find((d) => itemAt(c, d)?.id === x);
      if (heat) {
        if (itemAt(c, heat)?.cook === 'cooked') return tap(heat.id);
        continue;
      }
      return freeOf(c, hk).length > 0 ? tap(dispenserOf(c, x).id) : null;
    }
    if (needsBoard(x)) {
      const board = ofKind(c, 'board').find((d) => itemAt(c, d)?.id === x);
      if (board) return tap(board.id);
      return freeOf(c, 'board').length > 0 ? tap(dispenserOf(c, x).id) : null;
    }
    return tap(dispenserOf(c, x).id);
  }
  return null;
}

/**
 * Ticks until an item on a heat station can be pulled: until it is cooked, or for a well-done
 * ticket until the last seconds before it burns.
 * @param c - context
 * @param def - the heat station
 * @param item - the food on it
 * @param wellDone - true when it must be pulled in the well-done window
 * @returns ticks to wait (0 when it can be pulled now)
 */
function heatEta(c: Ctx, def: StationDef, item: IngredientItem, wellDone: boolean): number {
  const cook = cookOf(getIngredient(item.id));
  if (!cook) return 0;
  const progress = c.s.stations[def.id]?.progressTicks ?? 0;
  if (wellDone) {
    const burnAt = Math.round(cook.burnSec * TICKS_PER_SEC);
    const window = Math.round((getModifier('wellDone').wellDoneWindowSec ?? 0) * TICKS_PER_SEC);
    return Math.max(0, burnAt - window + 3 - progress);
  }
  return Math.max(0, Math.round(cook.cookSec * TICKS_PER_SEC) - progress);
}

/**
 * Classify one food lying on a station for a wanted ingredient.
 * @param c - context
 * @param def - the station it lies on
 * @param item - the food
 * @param id - the wanted ingredient
 * @param cutWanted - true when `id` comes from cutting a baked food (so the whole food must be carried to a board)
 * @param wellDone - true when the dish wants it pulled in the well-done window
 * @returns where the item stands, or null when it is no use for this want
 */
function classify(c: Ctx, def: StationDef, item: IngredientItem, id: string, cutWanted: boolean, wellDone: boolean): Loc | null {
  const whole = cutWanted && item.id !== id;
  if (HEAT_KINDS.includes(def.kind)) {
    if (whole) {
      const free = freeOf(c, 'board').length > 0;
      return { kind: 'chef', def, tap: item.cook === 'cooked' && free ? tap(def.id) : null };
    }
    return { kind: 'ready', def, eta: heatEta(c, def, item, wellDone) };
  }
  if (def.kind === 'board') {
    if (whole) return isReady(item) ? { kind: 'chef', def, tap: tap(def.id) } : null;
    if (isReady(item)) return { kind: 'ready', def, eta: 0 };
    const next = nextStep(item);
    if (next?.kind === 'chop') return { kind: 'chef', def, tap: tap(def.id) };
    if (next?.kind === 'cook') return { kind: 'chef', def, tap: freeOf(c, next.station).length > 0 ? tap(def.id) : null };
    return null;
  }
  if (isMachineKind(def.kind)) {
    if (!whole && isReady(item)) return { kind: 'ready', def, eta: 0 };
    const next = nextStep(item);
    // A raw made food waits on the table for the chef to carry it to the heat.
    if (next?.kind === 'cook') return { kind: 'chef', def, tap: freeOf(c, next.station).length > 0 ? tap(def.id) : null };
    return null;
  }
  return null;
}

/**
 * Work out where one wanted ingredient stands and claim the station that holds it, so a second
 * ticket wanting the same ingredient looks elsewhere.
 * @param c - context
 * @param id - the wanted ingredient
 * @param wellDone - true when the dish wants it pulled in the well-done window
 * @returns its status
 */
function locate(c: Ctx, id: string, wellDone: boolean): Loc {
  const cut = slicedFrom(id);
  const baseId = cut ? cut.source.id : id;
  const def = getIngredient(id);
  const prod = producerOf(baseId);

  // 1. Food that already exists somewhere: take the most advanced one.
  let best: { loc: Loc; def: StationDef; rank: number } | null = null;
  for (const d of c.level.stations) {
    if (c.claimed.has(d.id)) continue;
    const item = itemAt(c, d);
    if (!item || item.cook === 'burnt') continue;
    if (item.id !== id && !(cut && item.id === baseId)) continue;
    const loc = classify(c, d, item, id, cut !== null, wellDone);
    if (!loc) continue;
    const rank = loc.kind === 'ready' ? loc.eta : loc.kind === 'chef' ? 100000 + (loc.tap ? 0 : 1) : 200000;
    if (!best || rank < best.rank) best = { loc, def: d, rank };
  }
  if (best) {
    c.claimed.add(best.def.id);
    return best.loc;
  }

  // 2. A machine that is partly or fully loaded for it.
  if (prod) {
    const m = nearest(
      c,
      ofKind(c, prod.machine.kind).filter(
        (d) => !c.claimed.has(d.id) && !c.s.stations[d.id]?.thing && inputsOf(c, d).length > 0 && isSubMultiset(inputsOf(c, d), prod.recipe.inputs),
      ),
    );
    if (m) {
      c.claimed.add(m.id);
      const full = matchesInputs(inputsOf(c, m), prod.recipe);
      const progress = c.s.stations[m.id]?.progressTicks ?? 0;
      const left = Math.max(0, Math.round(prod.recipe.workSec * TICKS_PER_SEC) - progress);
      const needsHeat = heatKind(baseId) !== null || cut !== null;
      if (full && !prod.machine.attended && !needsHeat) return { kind: 'ready', def: m, eta: left };
      // Attended machines and anything that still has to bake need the chef.
      // What is still to load costs its fetch trips; the machine's own work only runs while the chef is there.
      const remaining = [...prod.recipe.inputs];
      for (const have of inputsOf(c, m)) remaining.splice(remaining.indexOf(have), 1);
      const hop = hopNow;
      let cost = hop + (prod.machine.attended ? (full ? left : Math.round(prod.recipe.workSec * TICKS_PER_SEC)) : 0);
      for (const x of remaining) cost += inputCost(x);
      return { kind: 'chef', def: m, tap: full ? (prod.machine.attended ? tap(m.id) : null) : feedMachine(c, baseId), cost };
    }
  }

  // 3. Not started.
  if (prod) {
    const hk = heatKind(baseId);
    const roomHeat = hk === null || freeOf(c, hk).length > headingTo(c, hk);
    const roomBoard = !cut || freeOf(c, 'board').length > 0;
    return { kind: 'none', start: roomHeat && roomBoard ? feedMachine(c, baseId) : null, longTimer: true };
  }
  const steps = stepsOf(def);
  const first = steps[0];
  if (!first) return { kind: 'plain' };
  if (first.kind === 'cook') {
    return { kind: 'none', start: freeOf(c, first.station).length > headingTo(c, first.station) ? tap(dispenserOf(c, id).id) : null, longTimer: true };
  }
  return { kind: 'none', start: freeOf(c, 'board').length > 0 ? tap(dispenserOf(c, id).id) : null, longTimer: false };
}

/**
 * The ingredients a ticket's dish needs.
 * @param ticket - an open ticket
 * @returns the layer order (ordered dishes) and the wanted ids
 */
function wantOf(ticket: Ticket): { order: readonly string[] | null; want: string[] } {
  // A combo ticket is served one part at a time: prepare the first part still open.
  const recipe = getRecipe(nextRecipeId(ticket));
  const order = recipe.ordered ? (recipe.order ?? recipe.items) : null;
  return { order, want: order ? [...order] : requiredItems(recipe, ticket.modifier) };
}

/**
 * Work out every open ticket in turn (oldest first): what the plate in hand already covers and
 * where each missing item stands. Food is claimed oldest ticket first, so the older order gets
 * the food that is already cooking.
 * @param c - context (its claim set is filled in)
 * @param plate - the plate in hand, or null
 * @returns one plan per open ticket
 */
function planTickets(c: Ctx, plate: readonly IngredientItem[] | null): TicketPlan[] {
  const plans: TicketPlan[] = [];
  c.s.tickets.forEach((ticket, index) => {
    const { order, want } = wantOf(ticket);
    const have = plate ?? [];
    let missing: string[] | null;
    if (order) missing = have.every((it, i) => order[i] === it.id) ? order.slice(have.length) : null;
    else missing = missingItems(want, have);
    const compatible = missing !== null;
    const left = missing ?? (order ? [...order] : want);
    const wellDoneId = ticket.modifier?.kind === 'wellDone' ? ticket.modifier.ingredient : null;
    const needs: Need[] = left.map((id) => ({ id, wellDone: id === wellDoneId, loc: { kind: 'plain' } }));
    // Locate the slowest things first so they claim the best-placed food.
    for (const n of needs) n.loc = locate(c, n.id, n.wellDone);
    plans.push({ ticket, index, order, compatible, needs });
  });
  return plans;
}

/**
 * Whether a missing item will be on hand soon enough to start building the plate.
 * @param loc - the item's status
 * @param withinTicks - how long the chef may wait for it
 * @returns true when it is plain, or ready within the window
 */
function soon(loc: Loc, withinTicks: number): boolean {
  return loc.kind === 'plain' || (loc.kind === 'ready' && loc.eta <= withinTicks);
}

/**
 * Ticks of knife work an ingredient needs.
 * @param id - ingredient id
 * @returns ticks of chopping
 */
function chopTicks(id: string): number {
  return stepsOf(getIngredient(id)).reduce((sum, st) => sum + (st.kind === 'chop' ? Math.round(st.chopSec * TICKS_PER_SEC) : 0), 0);
}

/**
 * Ticks a plain heat item takes to cook, 0 for anything else.
 * @param id - ingredient id
 * @returns ticks
 */
function cookTicks(id: string): number {
  return producerOf(id) ? 0 : Math.round((cookOf(getIngredient(id))?.cookSec ?? 0) * TICKS_PER_SEC);
}

/**
 * Chef time of just the next tap on a chef-work item (a chop, one machine load, the attended work),
 * which is what an action commits the chef to before the next decision.
 * @param loc - a `chef` status
 * @returns ticks
 */
function stepCost(loc: Extract<Loc, { kind: 'chef' }>): number {
  const hop = hopNow;
  return Math.min(loc.cost ?? 2 * hop, 2 * hop + 50);
}

/**
 * Ticks until a wanted heat item is done: its remaining cook time when it is on the heat, its
 * whole cook time when it has not been started, 0 for everything else.
 * @param need - a wanted item
 * @returns ticks
 */
function heatEtaOf(need: Need): number {
  const loc = need.loc;
  if (loc.kind === 'ready') return HEAT_KINDS.includes(loc.def.kind) ? loc.eta : 0;
  if (loc.kind === 'none') return cookTicks(need.id);
  return 0;
}

/**
 * Rough chef time to fetch one machine input and load it.
 * @param x - the input's ingredient id
 * @returns ticks
 */
function inputCost(x: string): number {
  const hop = hopNow;
  return heatKind(x) ? 3 * hop : needsBoard(x) ? 4 * hop + chopTicks(x) : 2 * hop;
}

/**
 * Rough chef time to start (and, for chains, finish) an ingredient that has not been started.
 * An estimate for judging burn risk, not a simulation.
 * @param id - ingredient id
 * @param withHeatStart - true to count the trips that start a heat item (false when the caller adds them itself)
 * @returns ticks
 */
function startCost(id: string, withHeatStart: boolean): number {
  const hop = hopNow;
  const cut = slicedFrom(id);
  if (cut) return startCost(cut.source.id, withHeatStart) + 3 * hop + Math.round(cut.chopSec * TICKS_PER_SEC);
  const prod = producerOf(id);
  if (prod) {
    let sum = hop + (prod.machine.attended ? Math.round(prod.recipe.workSec * TICKS_PER_SEC) : 0);
    for (const x of prod.recipe.inputs) sum += inputCost(x);
    if (heatKind(id)) sum += 2 * hop;
    return sum;
  }
  const first = stepsOf(getIngredient(id))[0];
  if (first?.kind === 'cook') return withHeatStart ? 2 * hop : 0;
  if (first?.kind === 'chop') return 2 * hop + chopTicks(id);
  return 0;
}

/**
 * Rough chef time to finish one ticket from where it stands: every trip that is still needed plus
 * the plate and the hatch.
 * @param plan - the ticket's plan
 * @param withHeatStart - true to count the trips that start heat items
 * @returns ticks
 */
function ticketCost(plan: TicketPlan, withHeatStart: boolean): number {
  const hop = hopNow;
  let sum = 2 * hop;
  for (const n of plan.needs) {
    const loc = n.loc;
    if (loc.kind === 'none') sum += startCost(n.id, withHeatStart) + hop;
    else if (loc.kind === 'chef') sum += loc.cost ?? 2 * hop + (loc.def.kind === 'board' ? chopTicks(n.id) : 0);
    else sum += hop;
  }
  return sum;
}

/**
 * Rough chef time until the chef first pulls food off the heat for a ticket: the preparation that
 * has to happen first (chops, machine work) plus fetching the plate. Heat items are pulled first
 * when the plate is built, so the plain items do not count.
 * @param c - context
 * @param plan - the ticket's plan
 * @returns ticks
 */
function ticksToFirstPull(c: Ctx, plan: TicketPlan): number {
  const hop = hopNow;
  const rack = nearest(c, ofKind(c, 'plateRack'))!;
  const heat = plan.needs.find((n) => n.loc.kind === 'ready' && HEAT_KINDS.includes(n.loc.def.kind));
  // The plate comes first, then the walk from the rack to the food.
  let sum = 5 * (manhattan(c.chef.pos, rack.pos) + (heat && heat.loc.kind === 'ready' ? manhattan(rack.pos, heat.loc.def.pos) : 0)) + 2;
  for (const n of plan.needs) {
    const loc = n.loc;
    if (loc.kind === 'none') sum += startCost(n.id, false);
    else if (loc.kind === 'chef') sum += loc.cost ?? 2 * hop + (loc.def.kind === 'board' ? chopTicks(n.id) : 0);
  }
  return sum;
}

/**
 * Manhattan distance between two tiles.
 * @param a - a tile
 * @param b - another tile
 * @returns tiles
 */
function manhattan(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/**
 * Chef time to build and serve a ticket whose food is all ready, walking rack, food, hatch from
 * where the chef stands (each leg 5 ticks a tile, plus one tick per tap).
 * @param c - context
 * @param plan - the ticket's plan
 * @returns ticks
 */
function assembleTicks(c: Ctx, plan: TicketPlan): number {
  const rack = nearest(c, ofKind(c, 'plateRack'))!;
  const hatch = nearest(c, ofKind(c, 'hatch'))!;
  let at = c.chef.pos;
  let ticks = 0;
  const go = (def: StationDef): void => {
    ticks += 5 * manhattan(at, def.pos) + 1;
    at = def.pos;
  };
  go(rack);
  const stops = plan.needs.map((n) => (n.loc.kind === 'plain' ? dispenserOf(c, n.id) : n.loc.kind === 'ready' ? n.loc.def : null)).filter((d): d is StationDef => d !== null);
  // Greedy nearest-next order, the way a chef would walk it.
  while (stops.length > 0) {
    let bi = 0;
    for (let i = 1; i < stops.length; i++) if (manhattan(at, stops[i]!.pos) < manhattan(at, stops[bi]!.pos)) bi = i;
    go(stops.splice(bi, 1)[0]!);
  }
  go(hatch);
  return ticks;
}

/**
 * The tap that takes a finished item off its station (or plates it, if a plate is in hand). A
 * well-done item is pulled inside its short window: the chef first stands next to the station,
 * then taps only while the window is open (an empty list means "keep waiting here").
 * @param c - context
 * @param need - the item
 * @param loc - its location (must be `ready`)
 * @returns the command list
 */
function pullFrom(c: Ctx, need: Need, loc: Extract<Loc, { kind: 'ready' }>): Command[] {
  const heat = loc.def;
  if (!need.wellDone || !HEAT_KINDS.includes(heat.kind)) return loc.eta > 0 ? [] : tap(heat.id);
  const item = itemAt(c, heat);
  if (!item || item.cook === 'burnt') return [];
  if (!isAdjacent(c.chef.pos, heat)) return [{ type: 'tapFloor', chef: 0, to: approachTiles(c.level, heat)[0]! }];
  const burnAt = Math.round((cookOf(getIngredient(item.id))?.burnSec ?? 0) * TICKS_PER_SEC);
  const window = Math.round((getModifier('wellDone').wellDoneWindowSec ?? 0) * TICKS_PER_SEC);
  const ticks = c.s.stations[heat.id]?.progressTicks ?? 0;
  // A small margin on both sides: a tap lands on the very next tick, so aim inside the window.
  return ticks >= burnAt - window + 3 && ticks < burnAt - 3 ? tap(heat.id) : [];
}

/**
 * Pick the next tap for chef 0.
 * @param s - current state
 * @returns at most one command
 */
export function pipelinedCommands(s: GameState): Command[] {
  const chef = s.chefs[0];
  if (!chef || chef.queue.length > 0 || chef.path.length > 0) return [];
  const level: LevelDef = getLevel(s.levelId);
  hopNow = levelHop(level);
  const c: Ctx = { s, level, chef, claimed: new Set() };
  const trash = ofKind(c, 'trash')[0]!;
  const held = chef.held;
  const sink = ofKind(c, 'sink')[0];
  const wash = (): Command[] | null => (sink && !held && (s.dirty ?? 0) > 0 ? tap(sink.id) : null);

  // A blown fuse stops the machines: go and reset it before anything else.
  if (s.power?.blown) {
    const fuse = ofKind(c, 'fuseBox')[0];
    if (fuse) return tap(fuse.id);
  }
  // Fire first (levels with fire only): spray whatever burns, hands full or not.
  const extinguisher = ofKind(c, 'extinguisher')[0];
  if (extinguisher && level.stations.some((d) => s.stations[d.id]?.fire !== undefined)) return tap(extinguisher.id);

  const slack = PIPELINE.assembleWithinSec * TICKS_PER_SEC;

  // ---- Holding a plate: finish the dish it was started for. ----
  if (held?.kind === 'plate') {
    const plans = planTickets(c, held.items);
    const target = plans.find((p) => p.compatible && p.needs.every((n) => soon(n.loc, slack)));
    if (!target) {
      // Nothing can be finished from here (food burnt, or the ticket walked out). An empty plate goes
      // back to the rack so the hands are free; a plate with food waits while something may still
      // come, otherwise it is thrown out and the dish starts over.
      if (held.items.length === 0) return tap(nearest(c, ofKind(c, 'plateRack'))!.id);
      return plans.some((p) => p.compatible && p.needs.every((n) => n.loc.kind !== 'none')) ? [] : tap(trash.id);
    }
    if (target.needs.length === 0) return tap(nearest(c, ofKind(c, 'hatch'))!.id);
    // Ordered dishes take only the next layer; anything else may take what is ready, nearest first.
    const pool = target.order ? target.needs.slice(0, 1) : target.needs;
    // Food that can burn is pulled first; plain items wait in their crates for as long as it takes.
    // Among them, the one with the least time left before it burns goes first.
    const burnLeftOf = (n: Need): number => {
      if (n.loc.kind !== 'ready' || !HEAT_KINDS.includes(n.loc.def.kind)) return Infinity;
      const it = itemAt(c, n.loc.def);
      const cook = it ? cookOf(getIngredient(it.id)) : undefined;
      return cook ? Math.round(cook.burnSec * TICKS_PER_SEC) - (s.stations[n.loc.def.id]?.progressTicks ?? 0) : Infinity;
    };
    const rankOf = (n: Need): number => (n.loc.kind === 'ready' && HEAT_KINDS.includes(n.loc.def.kind) ? 0 : n.loc.kind === 'ready' ? 1 : 2);
    const where = (n: Need): StationDef => (n.loc.kind === 'plain' ? dispenserOf(c, n.id) : (n.loc as Extract<Loc, { kind: 'ready' }>).def);
    // A well-done item has a short window: head for it once the walk there takes about as long as the wait.
    const windowItem = pool.find((n) => n.wellDone && n.loc.kind === 'ready');
    if (windowItem && windowItem.loc.kind === 'ready' && windowItem.loc.eta <= 5 * manhattan(c.chef.pos, windowItem.loc.def.pos) + 40) {
      return pullFrom(c, windowItem, windowItem.loc);
    }
    // A heat item that is nearly done and burns sooner than the ones already done is worth the short wait.
    const heatItems = pool.filter((n) => n.loc.kind === 'ready' && HEAT_KINDS.includes(n.loc.def.kind) && !n.wellDone && n.loc.eta <= PIPELINE.waitForNearlyDoneTicks);
    const allHeat = pool.filter((n) => n.loc.kind === 'ready' && HEAT_KINDS.includes(n.loc.def.kind) && !n.wellDone);
    let mostPressed: Need | null = null;
    for (const n of heatItems) if (mostPressed === null || burnLeftOf(n) < burnLeftOf(mostPressed)) mostPressed = n;
    if (mostPressed && mostPressed.loc.kind === 'ready' && mostPressed.loc.eta > 0) return [];
    let pick: Need | null = null;
    for (const n of pool) {
      if (n.loc.kind !== 'plain' && !(n.loc.kind === 'ready' && n.loc.eta === 0 && !n.wellDone)) continue;
      const better =
        pick === null ||
        rankOf(n) < rankOf(pick) ||
        (rankOf(n) === rankOf(pick) && (rankOf(n) === 0 ? burnLeftOf(n) < burnLeftOf(pick) : dist(c, where(n)) < dist(c, where(pick))));
      if (better) pick = n;
    }
    // A side trip for a plain item is only taken when the chef is back at the heat before it burns.
    if (pick && rankOf(pick) > 0) {
      const detour = 5 * (manhattan(c.chef.pos, where(pick).pos) + 1) + 2;
      for (const h of allHeat) {
        if (h.loc.kind !== 'ready') continue;
        const back = 5 * manhattan(where(pick).pos, h.loc.def.pos);
        if (Math.max(h.loc.eta, detour + back) + PIPELINE.burnMarginTicks / 2 > burnLeftOf(h)) {
          pick = null;
          break;
        }
      }
      // Rather than risk it, wait here for the heat item.
      if (pick === null && allHeat.some((h) => h.loc.kind === 'ready' && h.loc.eta > 0)) return [];
    }
    // Items that must be pulled in a window (or are still cooking) come after the easy ones.
    pick ??= pool.find((n) => n.loc.kind === 'ready') ?? null;
    if (!pick) return [];
    if (pick.loc.kind === 'plain') return tap(dispenserOf(c, pick.id).id);
    if (pick.loc.kind === 'ready') return pullFrom(c, pick, pick.loc);
    return [];
  }

  // ---- Holding a loose ingredient: put it where it goes. ----
  if (held?.kind === 'ingredient') {
    const item = held.item;
    const next = nextStep(item);
    if (next?.kind === 'cook' && item.cook === 'raw') {
      const free = freeOf(c, next.station)[0];
      if (free) return tap(free.id);
    }
    if (next?.kind === 'chop') {
      const free = freeOf(c, 'board')[0];
      if (free) return tap(free.id);
    }
    // A baked pizza some open ticket wants sliced goes on a free board to be cut.
    const cutInto = getIngredient(item.id).slice?.into;
    if (cutInto && isReady(item) && s.tickets.some((t) => wantOf(t).want.includes(cutInto))) {
      const free = freeOf(c, 'board')[0];
      if (free) return tap(free.id);
    }
    if (isReady(item)) {
      // A finished ingredient may be an input for a machine that has room for it.
      const targets = level.stations.filter((d) => {
        if (!isMachineKind(d.kind) || s.stations[d.id]?.thing) return false;
        const after = [...inputsOf(c, d), item.id];
        return MACHINES[d.kind].recipes.some((r) => isSubMultiset(after, r.inputs));
      });
      // Prefer a machine that is already part loaded for this food.
      const loaded = targets.filter((d) => inputsOf(c, d).length > 0);
      const target = nearest(c, loaded.length > 0 ? loaded : targets);
      if (target) return tap(target.id);
    }
    return tap(trash.id);
  }

  // ---- Hands empty. ----
  // Clear burnt food off the heat first: it is useless and blocks the station.
  for (const def of HEAT_KINDS.flatMap((k) => ofKind(c, k))) {
    if (itemAt(c, def)?.cook === 'burnt') return tap(def.id);
  }

  const plans = planTickets(c, null);
  if (plans.length === 0) return wash() ?? [];

  const rack = nearest(c, ofKind(c, 'plateRack'))!;
  /** The first ticket whose whole dish can be put together right now. */
  const buildables = plans.filter((p) => p.needs.every((n) => soon(n.loc, slack)));
  const assembleCmd = (plan: TicketPlan): Command[] => {
    // Washing is slow: with one plate left it only comes first when no food is about to burn.
    const spare = slackOf.get(plan) ?? Infinity;
    if (s.plates <= 0 || (s.plates <= 1 && spare > 2 * hopNow)) {
      const washing = wash();
      if (washing) return washing;
    }
    return s.plates <= 0 ? [] : tap(rack.id);
  };

  // Burn deadlines: for every ticket with food already on the heat, how many ticks of spare time
  // the chef has before that food burns, once the work still needed to reach it is done.
  const slackOf = new Map<TicketPlan, number>();
  for (const p of plans) {
    let burnLeft = Infinity;
    for (const n of p.needs) {
      if (n.loc.kind !== 'ready' || !HEAT_KINDS.includes(n.loc.def.kind)) continue;
      const it = itemAt(c, n.loc.def);
      const cook = it ? cookOf(getIngredient(it.id)) : undefined;
      if (!cook) continue;
      burnLeft = Math.min(burnLeft, Math.round(cook.burnSec * TICKS_PER_SEC) - (s.stations[n.loc.def.id]?.progressTicks ?? 0));
    }
    if (burnLeft < Infinity) slackOf.set(p, burnLeft - ticksToFirstPull(c, p));
  }
  /** Whether the chef can spend `cost` ticks on something else for ticket `p` without letting another ticket's food burn. */
  const affordable = (p: TicketPlan, cost: number): boolean => {
    for (const [q, spare] of slackOf) if (q !== p && spare < cost + PIPELINE.burnMarginTicks) return false;
    return true;
  };

  /** Heat items (and machine chains) to start, oldest ticket first; each judged by the work queued ahead of it. */
  const heatStarts = (force: boolean): Array<{ plan: TicketPlan; cmd: Command[]; cost: number }> => {
    const out: Array<{ plan: TicketPlan; cmd: Command[]; cost: number }> = [];
    let backlog = 0;
    for (const p of plans) {
      // A dish that already has food on the heat is committed: its other items follow whatever the queue looks like.
      const committed = p.needs.some((n) => n.loc.kind === 'ready' && HEAT_KINDS.includes(n.loc.def.kind));
      if (p.index < Math.max(PIPELINE.heatAhead, PIPELINE.chainAhead) && (!force || p.index === 0 || committed)) {
        const own = PIPELINE.backlogFactor * backlog + ticksToFirstPull(c, p);
        // The slowest food starts first, so the dish's heat items come off together.
        const starts = p.needs
          .filter((n) => n.loc.kind === 'none' && n.loc.longTimer && n.loc.start)
          .sort((a, b) => cookTicks(b.id) - cookTicks(a.id));
        for (const n of starts) {
          if (n.loc.kind !== 'none' || !n.loc.start) continue;
          // Machine chains (pizza, shakes) are no burn risk at the start; plain heat items are.
          const cook = producerOf(n.id) ? undefined : cookOf(getIngredient(n.id));
          // Plain heat items and machine chains are limited to the first few tickets, each by its own count.
          if (p.index >= (cook ? PIPELINE.heatAhead : PIPELINE.chainAhead)) continue;
          if (cook) {
            // A quick item waits until the slowest other heat item of the dish is close to done, so it
            // does not sit burning while the chef is busy elsewhere.
            const cookX = Math.round(cook.cookSec * TICKS_PER_SEC);
            const burnX = Math.round(cook.burnSec * TICKS_PER_SEC);
            // Ordered dishes pull their layers in sequence, so a later layer is due a little later.
            const due = (id: string): number => (p.order ? p.order.indexOf(id) * Math.round(hopNow * 0.6) : 0);
            const others = p.needs.filter((o) => o !== n).map((o) => heatEtaOf(o) + due(n.id) - due(o.id));
            if (Math.max(0, ...others) > cookX + (burnX - cookX) / 2) continue;
            if (!force && !committed && own + PIPELINE.burnMarginTicks >= burnX) continue;
            // Not too early either: the chef should reach it soon after it is done, not near its burn time.
            if (!force && !committed && own > cookX + (burnX - cookX) * PIPELINE.startLateShare) continue;
            // And not while other food of this dish is already close to burning.
            if (!force && (slackOf.get(p) ?? Infinity) < 2 * hopNow + PIPELINE.burnMarginTicks) continue;
          }
          out.push({ plan: p, cmd: n.loc.start, cost: 2 * hopNow + chopTicks(n.id) + (cook ? 0 : 50) });
        }
      }
      // A ticket is not out of the way until its food is done as well as the chef work, so the wait counts too.
      backlog += Math.max(ticketCost(p, true), Math.max(0, ...p.needs.map(heatEtaOf)) + 2 * hopNow);
    }
    return out;
  };

  // Candidate next taps, best first. The first one that does not let other food burn is taken.
  const cands: Array<{ plan: TicketPlan; cmd: Command[]; cost: number }> = [...heatStarts(false)];
  // Serving a younger ticket first breaks the streak, so only the oldest is built eagerly; the rest wait until nothing else is useful.
  for (const b of buildables.filter((p) => p.index === 0)) cands.push({ plan: b, cmd: assembleCmd(b), cost: assembleTicks(c, b) });
  for (const p of plans.slice(0, PIPELINE.lookahead)) {
    for (const n of p.needs) {
      if (n.loc.kind === 'chef' && n.loc.tap) cands.push({ plan: p, cmd: n.loc.tap, cost: stepCost(n.loc) });
    }
    for (const n of p.needs) {
      if (n.loc.kind === 'none' && !n.loc.longTimer && n.loc.start) cands.push({ plan: p, cmd: n.loc.start, cost: 2 * hopNow + chopTicks(n.id) });
    }
  }
  const pick = cands.find((cand) => cand.cmd.length > 0 && affordable(cand.plan, cand.cost));
  if (pick) return pick.cmd;
  // Nothing else is useful: a younger ticket that is ready may go now, rather than leave the chef standing.
  for (const b of buildables.filter((p) => p.index > 0)) {
    const cmd = assembleCmd(b);
    if (cmd.length > 0 && affordable(b, assembleTicks(c, b))) return cmd;
  }

  // Something else is about to burn: serve the most pressed ticket first, whatever it costs.
  let pressed: TicketPlan | null = null;
  for (const [q, spare] of slackOf) if (pressed === null || spare < slackOf.get(pressed)!) pressed = q;
  if (pressed) {
    if (buildables.includes(pressed)) return assembleCmd(pressed);
    const own = cands.find((cand) => cand.plan === pressed && cand.cmd.length > 0);
    if (own) return own.cmd;
  }
  // Idle: starting a heat item late beats standing around, so the burn check is waived.
  const late = heatStarts(true)[0];
  if (late) return late.cmd;
  // Nothing to do but wait: use the time to wash up.
  return wash() ?? [];
}

/**
 * Play a whole level with the pipelined bot.
 * @param levelId - level to play
 * @param seed - RNG seed
 * @param players - chefs in the kitchen; the bot drives chef 0 and the others stand still
 * @returns the final state
 */
export function playLevelPipelined(levelId: string, seed: number, players = 1): GameState {
  let s = createGame(levelId, seed, players);
  while (s.phase === 'playing') s = step(s, pipelinedCommands(s)).state;
  return s;
}
