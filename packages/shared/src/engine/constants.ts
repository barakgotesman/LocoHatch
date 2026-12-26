/** Fixed simulation step. Every host (browser, server) advances the engine in these units. */
export const TICK_MS = 50;
export const TICKS_PER_SEC = 1000 / TICK_MS;

/** Chef walking speed in tiles per second. */
export const CHEF_SPEED = 4.5;

/** Actions a chef can have queued, including the one being executed. */
export const MAX_QUEUE = 3;

/** Most ingredients that fit on one plate. */
export const MAX_PLATE_ITEMS = 5;
