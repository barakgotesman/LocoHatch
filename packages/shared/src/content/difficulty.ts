import type { TwistId } from './types.js';

/**
 * Tunables of the level difficulty measure (engine/difficulty.ts). Every weight turns one raw
 * factor of a level's data into "difficulty points"; the points add up to the level's score.
 * Retune here, never in the function. Points are only meaningful relative to other levels: the
 * unit is "about one point per extra thing a chef has to juggle".
 */
export const DIFFICULTY = {
  /** Points per handled step of an average dish (taps a chef makes for one dish). */
  stepsPerDish: 3,
  /** Points per distinct station kind in the kitchen (each is something to learn and walk to). */
  stationKinds: 1.2,
  /** Points per distinct ingredient the menu needs, machine inputs included. */
  ingredients: 0.6,
  /** Points per 10 tiles a chef walks to make an average dish (greedy route through the layout). */
  travelPer10Tiles: 2,
  /** Points per unattended station (heat or self-running machine): clocks ticking at once. */
  timers: 1.5,
  /** Points per kind of clock beyond the first (grill + fryer + toaster...): they cannot be watched together. */
  clockKinds: 2.5,
  /** Points per unit of burn tightness: 10 / (burnSec - cookSec), averaged over cooked foods. */
  burnTightness: 1.5,
  /** Points per step-per-minute of demand (orders per minute x steps per dish). */
  demand: 0.45,
  /** Points per open ticket allowed at once beyond two. */
  openTickets: 0.8,
  /** Points for impatient customers: patienceRef / patienceSec, times this. */
  patience: 4,
  /** The patience at which the patience factor is 1. */
  patienceRef: 80,
  /** Points for a cramped kitchen: chefs per walkable tile times this (4 chefs share the floor). */
  crowding: 18,
  /** Share of a wave level's burst rate (above its average rate) that counts as demand. 0 to 1. */
  wavePeakShare: 0.25,
  /** Points for ordered assembly: times the share of the menu that is an ordered dish (wrong layers are refused). */
  orderedMenu: 12,
  /** Points per twist system a level switches on (see TwistId). Data only; the systems live elsewhere. */
  twists: {
    modifiers: 4,
    regulars: 3,
    power: 5,
    fire: 5,
    movingTruck: 6,
    // Every served plate costs a wash trip (walk to the sink, stand there), so it weighs more than a flag.
    dirtyPlates: 7,
    waves: 10,
    combos: 5,
    // Floor obstacles that close a lane for a moment: more routing to read, not a new dish.
    movers: 4,
  } satisfies Record<TwistId, number>,
} as const;

/**
 * How much easier than the level before a new level may be (a fraction of that level's score)
 * before the ordering test fails, unless the level is marked `breather: true`.
 */
export const DIFFICULTY_TOLERANCE = 0.03;

/** Seeds the bot plays when the difficulty table reports its star share. */
export const DIFFICULTY_BOT_SEEDS: readonly number[] = [1, 2, 3, 4, 5];
