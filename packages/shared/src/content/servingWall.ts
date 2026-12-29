import type { StationDef } from './types.js';

/**
 * The top wall of a truck: ONE serving hatch (a single place to hand in a plate is enough, and
 * more only invite taps on the wrong tile) and, on every other tile of the run, a plain counter
 * so the chef gets more table space to stage ingredients near the pass.
 * The hatch takes the middle tile of the run so it stays central and easy to reach.
 * @param xs - the columns the old, wider serving window used on the top row
 * @returns the hatch (`hatch-0`) plus counters (`counter-top-<x>`) on the remaining columns
 */
export function servingWall(xs: readonly number[]): StationDef[] {
  const keep = xs[Math.floor((xs.length - 1) / 2)]!;
  return xs.map((x) => (x === keep ? { id: 'hatch-0', kind: 'hatch', pos: { x, y: 0 } } : { id: `counter-top-${x}`, kind: 'counter', pos: { x, y: 0 } }));
}
