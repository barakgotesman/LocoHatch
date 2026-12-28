/**
 * Tunables of moving obstacles (decision 0014). Every level with `movers` shares them.
 */

/** Ticks before a cart leaves at which the warning cue fires (a sound tick and a ghost preview). 10 = half a second. */
export const MOVER_WARN_TICKS = 10;

/** Longest a mover may close a route for, in ticks (2 s at 20 Hz). The reachability test enforces it. */
export const MOVER_MAX_CLOSURE_TICKS = 40;

/** How many tiles ahead a walking chef's path planner looks, expecting movers where they will be. */
export const MOVER_LOOKAHEAD_TILES = 4;
