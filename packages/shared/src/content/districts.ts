/**
 * Districts: the stretches of the road trip, as data. A district names a region of the map (its
 * look is decided by the web app, keyed by `region`), the levels that live in it, its time of day
 * and a one-line teaser. Presentation only: the engine never reads this. Adding a district is a
 * new entry here plus a region look in the web map; no enum or switch changes.
 *
 * The 20-level campaign has five districts of four levels each (docs/decisions/0014). Level ids
 * are listed even before the level exists: the map shows such slots as "coming soon" and the
 * tests make sure every id that does exist belongs to exactly one district.
 */

/** Broad light of a district; the per-level environments (envs.ts) refine it. */
export type TimeOfDay = 'noon' | 'afternoon' | 'goldenHour' | 'sunset' | 'dusk' | 'night';

/** One stretch of the road trip. */
export interface DistrictDef {
  /** Stable id, used in docs and dev tools. */
  id: string;
  /** Display name (also the postcard's stop name). */
  name: string;
  /** Map region id: picks the ground, props and token colour in apps/web (open-ended string). */
  region: string;
  /** Level ids in play order. Their position in the list is the slot order along the road. */
  levelIds: readonly string[];
  timeOfDay: TimeOfDay;
  /** One line about what the district feels like; for docs and dev tools, never shown in play. */
  teaser: string;
}

/** The campaign's districts in road order. */
export const DISTRICTS: readonly DistrictDef[] = [
  { id: 'office', name: 'Office Park', region: 'office', levelIds: ['1', '2', '3', '4'], timeOfDay: 'noon', teaser: 'Glass towers and lunch-break crowds.' },
  { id: 'gordon', name: 'Gordon Beach', region: 'beach', levelIds: ['5', '6', '7', '8'], timeOfDay: 'afternoon', teaser: 'Umbrellas, lifeguard towers and a sunset rush.' },
  { id: 'whiteCity', name: 'White City', region: 'whiteCity', levelIds: ['9', '10', '11', '12'], timeOfDay: 'goldenHour', teaser: 'Bauhaus balconies, kiosks, palms and cats on Dizengoff and Rothschild.' },
  { id: 'carmel', name: 'Carmel Market', region: 'market', levelIds: ['13', '14', '15', '16'], timeOfDay: 'dusk', teaser: 'Canopies, graffiti and neon from dusk to night.' },
  { id: 'jaffa', name: 'Jaffa Port', region: 'festival', levelIds: ['17', '18', '19', '20'], timeOfDay: 'sunset', teaser: 'Stone arches, a clock tower, boats and a festival.' },
];

/** Total level slots across all districts (built or not). */
export const CAMPAIGN_SLOT_COUNT: number = DISTRICTS.reduce((n, d) => n + d.levelIds.length, 0);

/** Every level id the districts list, in road order. */
export const DISTRICT_LEVEL_IDS: readonly string[] = DISTRICTS.flatMap((d) => d.levelIds);

/**
 * The district a level belongs to.
 * @param levelId - level id
 * @returns the district, or undefined for an id no district lists
 */
export function districtOfLevel(levelId: string): DistrictDef | undefined {
  return DISTRICTS.find((d) => d.levelIds.includes(levelId));
}
