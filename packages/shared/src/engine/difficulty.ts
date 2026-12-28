import { DIFFICULTY } from '../content/difficulty.js';
import { cookOf, getIngredient, slicedFrom, stepsOf } from '../content/ingredients.js';
import { MACHINES, isMachineKind, producerOf } from '../content/machines.js';
import { getRecipe } from '../content/recipes.js';
import { waveArrivalTicks } from '../content/waves.js';
import type { LevelDef, StationDef, StationKind, Vec } from '../content/types.js';
import { approachTiles, findPath, isWalkable } from './grid.js';

/**
 * Level difficulty, measured from the level's data alone. Pure: no RNG, no state, no UI. The
 * result is a score plus the breakdown that made it, so a designer can see WHY a level is hard
 * and a test can pin the campaign's difficulty order. Weights are tunables in content/difficulty.ts.
 */

/** Names of the factors, in the order the table prints them. */
export const DIFFICULTY_FACTORS = [
  'steps',
  'variety',
  'travel',
  'timers',
  'demand',
  'patience',
  'crowding',
  'twists',
] as const;
export type DifficultyFactor = (typeof DIFFICULTY_FACTORS)[number];

export interface DifficultyReport {
  /** Sum of all factor points. */
  total: number;
  /** Points per factor. */
  points: Record<DifficultyFactor, number>;
  /** The raw numbers behind the points, for the table and for tuning. */
  raw: {
    stepsPerDish: number;
    stationKinds: number;
    ingredients: number;
    tilesPerDish: number;
    unattended: number;
    clockKinds: number;
    burnTightness: number;
    ordersPerMin: number;
    demandStepsPerMin: number;
    maxOpenTickets: number;
    walkableTiles: number;
    chefs: number;
  };
}

/**
 * Handled steps of one ingredient: one tap to fetch it, plus one per preparation step. A
 * machine-made ingredient costs the sum of its inputs plus one tap to collect the result.
 * @param id - ingredient id
 * @returns steps
 */
export function itemSteps(id: string): number {
  // Cutting a ready ingredient (a pizza into slices) is one more step on top of making it whole.
  const cut = slicedFrom(id);
  if (cut) return itemSteps(cut.source.id) + 1;
  // A machine's product may need more work afterwards (a raw pizza still has to bake).
  const made = producerOf(id);
  if (made) return made.recipe.inputs.reduce((sum, input) => sum + itemSteps(input), 0) + 1 + stepsOf(getIngredient(id)).length;
  return 1 + stepsOf(getIngredient(id)).length;
}

/**
 * Handled steps of a whole dish: every item, plus fetching the plate and serving it.
 * @param recipeId - recipe id
 * @returns steps
 */
export function dishSteps(recipeId: string): number {
  return getRecipe(recipeId).items.reduce((sum, id) => sum + itemSteps(id), 2);
}

/**
 * Every ingredient a menu needs, including the inputs of machine-made ones.
 * @param recipes - recipe ids
 * @returns distinct ingredient ids
 */
function menuIngredients(recipes: readonly string[]): Set<string> {
  const out = new Set<string>();
  const add = (id: string): void => {
    out.add(id);
    const cut = slicedFrom(id);
    if (cut) add(cut.source.id);
    const made = producerOf(id);
    if (made) made.recipe.inputs.forEach(add);
  };
  for (const r of recipes) getRecipe(r).items.forEach(add);
  return out;
}

/**
 * The stations a chef visits, in order, to prepare one ingredient: its dispenser, then each
 * preparation step; for a machine-made ingredient, every input's trip and then the machine.
 * @param id - ingredient id
 * @returns station selectors: a kind, optionally narrowed to the dispenser of an ingredient
 */
function stopsFor(id: string): { kind: StationKind; ingredient?: string }[] {
  const cut = slicedFrom(id);
  if (cut) return [...stopsFor(cut.source.id), { kind: 'board' }];
  const made = producerOf(id);
  if (made) {
    const after = stepsOf(getIngredient(id)).map((step): { kind: StationKind } => ({ kind: step.kind === 'chop' ? 'board' : step.station }));
    return [...made.recipe.inputs.flatMap(stopsFor), { kind: made.machine.kind }, ...after];
  }
  const stops: { kind: StationKind; ingredient?: string }[] = [{ kind: 'crate', ingredient: id }];
  for (const step of stepsOf(getIngredient(id))) stops.push({ kind: step.kind === 'chop' ? 'board' : step.station });
  return stops;
}

/**
 * Length in tiles of the shortest walk from a tile to any tile beside a station.
 * @param level - level
 * @param from - start tile
 * @param to - target station
 * @returns tiles, or null when unreachable
 */
function walkTo(level: LevelDef, from: Vec, to: StationDef): number | null {
  const path = findPath(level, from, approachTiles(level, to));
  return path ? path.length : null;
}

/**
 * Tiles walked to make one dish by a single chef who always picks the nearest matching station:
 * plate rack, each item's stops in order, then the hatch. An index of layout friction, not a
 * simulation (it ignores waiting and carrying order).
 * @param level - level
 * @param recipeId - recipe
 * @returns tiles walked
 */
function dishTravel(level: LevelDef, recipeId: string): number {
  const wanted: { kind: StationKind; ingredient?: string }[] = [{ kind: 'plateRack' }];
  for (const id of getRecipe(recipeId).items) wanted.push(...stopsFor(id));
  wanted.push({ kind: 'hatch' });

  let at: Vec = level.chefSpawns[0] ?? { x: 0, y: 0 };
  let total = 0;
  for (const want of wanted) {
    const options = level.stations.filter(
      (s) => s.kind === want.kind && (want.ingredient === undefined || s.ingredient === want.ingredient),
    );
    let best: { station: StationDef; dist: number } | null = null;
    for (const s of options) {
      const dist = walkTo(level, at, s);
      if (dist !== null && (best === null || dist < best.dist)) best = { station: s, dist };
    }
    if (!best) continue;
    total += best.dist;
    // Stand on the tile we walked to, so the next leg starts beside this station.
    const path = findPath(level, at, approachTiles(level, best.station));
    at = path && path.length > 0 ? path[path.length - 1]! : at;
  }
  return total;
}

/**
 * Orders per minute averaged over the whole level, counting the faster rush at the end.
 * @param level - level
 * @returns arrivals per minute
 */
function ordersPerMin(level: LevelDef): number {
  // Wave levels: the schedule is data, so count the customers it brings. The average hides how
  // sharp a burst is, so a share of the burst's own rate (the fastest wave) is added on top.
  if (level.waves?.length) {
    const average = (waveArrivalTicks(level).length / level.durationSec) * 60;
    const burst = Math.max(...level.waves.map((w) => 60 / w.intervalSec));
    return average + DIFFICULTY.wavePeakShare * Math.max(0, burst - average);
  }
  const calm = Math.max(0, level.durationSec - level.rushSec);
  const arrivals = calm / level.spawnIntervalSec + level.rushSec / level.rushSpawnIntervalSec;
  return (arrivals / level.durationSec) * 60;
}

/**
 * Measure how hard a level is from its data.
 * @param level - the level
 * @returns the score and its breakdown
 */
export function levelDifficulty(level: LevelDef): DifficultyReport {
  const W = DIFFICULTY;
  const recipes = level.recipes;
  const avg = (f: (id: string) => number): number => recipes.reduce((sum, id) => sum + f(id), 0) / recipes.length;

  const stepsPerDish = avg(dishSteps);
  const orderedShare = avg((id) => (getRecipe(id).ordered ? 1 : 0));
  const stationKinds = new Set(level.stations.map((s) => s.kind)).size;
  const ingredients = menuIngredients(recipes).size;
  const tilesPerDish = avg((id) => dishTravel(level, id));

  // Clocks that tick with nobody watching: heat stations and machines declared unattended.
  const clockStations = level.stations.filter((s) => {
    if (s.kind === 'grill' || s.kind === 'fryer' || s.kind === 'toaster' || s.kind === 'oven') return true;
    return isMachineKind(s.kind) && !MACHINES[s.kind].attended;
  });
  const clocks = clockStations.length;
  const clockKinds = new Set(clockStations.map((s) => s.kind)).size;

  const cooked = [...menuIngredients(recipes)].map((id) => cookOf(getIngredient(id))).filter((c) => c !== undefined);
  const burnTightness = cooked.length === 0 ? 0 : cooked.reduce((sum, c) => sum + 10 / (c.burnSec - c.cookSec), 0) / cooked.length;

  const perMin = ordersPerMin(level);
  const demand = perMin * stepsPerDish;
  const walkable = countWalkable(level);
  const chefs = level.chefSpawns.length;

  const points: Record<DifficultyFactor, number> = {
    // Ordered dishes add planning on top of their taps: the plate must be built in sequence.
    steps: stepsPerDish * W.stepsPerDish + orderedShare * W.orderedMenu,
    variety: stationKinds * W.stationKinds + ingredients * W.ingredients,
    travel: (tilesPerDish / 10) * W.travelPer10Tiles,
    timers: clocks * W.timers + Math.max(0, clockKinds - 1) * W.clockKinds + burnTightness * W.burnTightness,
    demand: demand * W.demand + Math.max(0, level.maxOpenTickets - 2) * W.openTickets,
    patience: (W.patienceRef / level.patienceSec) * W.patience,
    crowding: (chefs / walkable) * W.crowding,
    twists: (level.twists ?? []).reduce((sum, t) => sum + W.twists[t], 0),
  };
  const total = DIFFICULTY_FACTORS.reduce((sum, f) => sum + points[f], 0);
  return {
    total,
    points,
    raw: {
      stepsPerDish,
      stationKinds,
      ingredients,
      tilesPerDish,
      unattended: clocks,
      clockKinds,
      burnTightness,
      ordersPerMin: perMin,
      demandStepsPerMin: demand,
      maxOpenTickets: level.maxOpenTickets,
      walkableTiles: walkable,
      chefs,
    },
  };
}

/**
 * Number of floor tiles chefs can stand on.
 * @param level - level
 * @returns count
 */
function countWalkable(level: LevelDef): number {
  let n = 0;
  for (let y = 0; y < level.rows; y++) for (let x = 0; x < level.cols; x++) if (isWalkable(level, { x, y })) n += 1;
  return n;
}
