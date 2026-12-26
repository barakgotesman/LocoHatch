/**
 * A fixed-size particle pool for crumbs, spatter, dust, coins and stars. Pure data in typed
 * arrays: spawning overwrites the oldest slot, and updating allocates nothing.
 */

/** Shapes drawn by the particle layer (one instanced mesh each). */
export const SHAPE = { bit: 0, coin: 1, star: 2 } as const;
/** One of the drawable shapes. */
export type Shape = (typeof SHAPE)[keyof typeof SHAPE];

/** Live particles. 96 covers several simultaneous bursts. */
export const CAPACITY = 96;

/** Struct-of-arrays particle storage. */
export interface Pool {
  /** x, y, z per slot. */
  pos: Float32Array;
  vel: Float32Array;
  /** Remaining and total life in seconds; remaining <= 0 means free. */
  life: Float32Array;
  total: Float32Array;
  size: Float32Array;
  gravity: Float32Array;
  shape: Uint8Array;
  color: Uint32Array;
  next: number;
}

/**
 * Allocate the arrays once per game.
 * @returns an empty pool
 */
export function createPool(): Pool {
  return {
    pos: new Float32Array(CAPACITY * 3),
    vel: new Float32Array(CAPACITY * 3),
    life: new Float32Array(CAPACITY),
    total: new Float32Array(CAPACITY),
    size: new Float32Array(CAPACITY),
    gravity: new Float32Array(CAPACITY),
    shape: new Uint8Array(CAPACITY),
    color: new Uint32Array(CAPACITY),
    next: 0,
  };
}

/** How one burst looks. Speeds are tiles per second. */
export interface Burst {
  shape: Shape;
  count: number;
  /** Colors as 0xRRGGBB, used in turn. */
  colors: readonly number[];
  size: number;
  /** Sideways speed. */
  spread: number;
  /** Upward speed. */
  up: number;
  gravity: number;
  life: number;
}

/**
 * Spawn a burst. With `still` (reduced motion) the pieces appear around the point and fade
 * without travelling.
 * @param pool - the pool
 * @param burst - look of the burst
 * @param x - origin
 * @param y - origin
 * @param z - origin
 * @param still - do not move
 */
export function emit(pool: Pool, burst: Burst, x: number, y: number, z: number, still = false): void {
  for (let n = 0; n < burst.count; n++) {
    const i = pool.next;
    pool.next = (i + 1) % CAPACITY;
    // Golden-angle spread: even, repeatable, no random numbers needed.
    const a = i * 2.39996;
    const k = 0.55 + 0.45 * (((i * 7) % 11) / 10);
    const offset = still ? 0.22 : 0.05;
    pool.pos[i * 3] = x + Math.cos(a) * offset * k;
    pool.pos[i * 3 + 1] = y;
    pool.pos[i * 3 + 2] = z + Math.sin(a) * offset * k;
    pool.vel[i * 3] = still ? 0 : Math.cos(a) * burst.spread * k;
    pool.vel[i * 3 + 1] = still ? 0 : burst.up * k;
    pool.vel[i * 3 + 2] = still ? 0 : Math.sin(a) * burst.spread * k;
    pool.gravity[i] = still ? 0 : burst.gravity;
    pool.life[i] = pool.total[i] = burst.life * (still ? 0.6 : 1);
    pool.size[i] = burst.size;
    pool.shape[i] = burst.shape;
    pool.color[i] = burst.colors[n % burst.colors.length] ?? 0xffffff;
  }
}

/**
 * Move every live particle forward.
 * @param pool - the pool
 * @param dt - seconds
 */
export function updatePool(pool: Pool, dt: number): void {
  for (let i = 0; i < CAPACITY; i++) {
    if (pool.life[i]! <= 0) continue;
    pool.life[i] = pool.life[i]! - dt;
    pool.vel[i * 3 + 1] = pool.vel[i * 3 + 1]! - pool.gravity[i]! * dt;
    pool.pos[i * 3] = pool.pos[i * 3]! + pool.vel[i * 3]! * dt;
    pool.pos[i * 3 + 1] = pool.pos[i * 3 + 1]! + pool.vel[i * 3 + 1]! * dt;
    pool.pos[i * 3 + 2] = pool.pos[i * 3 + 2]! + pool.vel[i * 3 + 2]! * dt;
  }
}

/**
 * Drawn size of a slot: full for most of its life, shrinking away at the end.
 * @param pool - the pool
 * @param i - slot
 * @returns size, 0 when free
 */
export function particleSize(pool: Pool, i: number): number {
  const life = pool.life[i]!;
  if (life <= 0) return 0;
  return pool.size[i]! * Math.min(1, (life / pool.total[i]!) * 2.5);
}
