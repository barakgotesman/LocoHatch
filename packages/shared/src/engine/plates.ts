import type { LevelDef, PlateSupply } from '../content/types.js';

/**
 * The supply a level without a `plates` entry gets: as many plates as orders can be open at once,
 * plus one per chef for their hands. Generous on purpose, so it only stops plate spam.
 * @param level - level definition
 * @returns the default supply
 */
export function defaultPlateSupply(level: LevelDef): PlateSupply {
  return { base: level.maxOpenTickets, perChef: 1 };
}

/**
 * How many plates exist in a level for a party size.
 * @param level - level definition
 * @param chefs - number of chefs in the kitchen
 * @param extraPlates - plates added by a truck upgrade (the bigger plate rack); 0 until upgrades exist
 * @returns the total number of plates (always at least 1)
 */
export function plateTotal(level: LevelDef, chefs: number, extraPlates = 0): number {
  const supply = level.plates ?? defaultPlateSupply(level);
  return Math.max(1, supply.base + supply.perChef * chefs + extraPlates);
}
