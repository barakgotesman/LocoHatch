/** Fixed simulation step. Every host (browser, server) advances the engine in these units. */
export const TICK_MS = 50;
export const TICKS_PER_SEC = 1000 / TICK_MS;

/**
 * Chef walking speed in tiles per second. 4 matches the speed the M1 phone feel test was done
 * at (movement used to drop the remainder at each tile centre, so 4.5 walked like 4).
 */
export const CHEF_SPEED = 4;

/** Dash speed as a multiple of walking speed. */
export const DASH_SPEED_MULT = 2.2;

/** Seconds after a dash starts before the next one is allowed, so dashing stays a burst. */
export const DASH_COOLDOWN_SEC = 1.5;

/** Actions a chef can have queued, including the one being executed. */
export const MAX_QUEUE = 3;

/** Most ingredients that fit on one plate. */
export const MAX_PLATE_ITEMS = 5;
