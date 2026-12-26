/** A position on the truck grid. Integer for stations, fractional for a moving chef. */
export interface Vec {
  x: number;
  y: number;
}

/** Stations that cook food unattended. */
export type HeatStationKind = 'grill' | 'fryer';

/** Cooking timings of an ingredient that needs heat. All in seconds since it hit the heat. */
export interface CookDef {
  /** Which kind of heat station cooks it. */
  station: HeatStationKind;
  /** Seconds on the heat until it is done. */
  cookSec: number;
  /** Seconds on the heat until it burns. Must be greater than cookSec. */
  burnSec: number;
  /** Seconds after "done" in which pulling it earns the perfect-timing bonus. */
  perfectSec: number;
}

/** Chopping time of an ingredient that must be cut on a board before plating. */
export interface ChopDef {
  /** Seconds of a chef standing at the board until it is chopped. */
  chopSec: number;
}

export interface IngredientDef {
  id: string;
  name: string;
  /** Present only for ingredients that must be cooked before they can be plated. */
  cook?: CookDef;
  /** Present only for ingredients that must be chopped before they can be plated. */
  chop?: ChopDef;
}

export interface RecipeDef {
  id: string;
  name: string;
  /** Ingredient ids that must be on the plate, in any order. */
  items: string[];
  /** Base points for serving the dish. */
  value: number;
}

export type StationKind = 'crate' | 'counter' | HeatStationKind | 'board' | 'plateRack' | 'hatch' | 'trash';

export interface StationDef {
  id: string;
  kind: StationKind;
  pos: Vec;
  /** Crates only: the ingredient they hand out. */
  ingredient?: string;
}

export interface LevelDef {
  id: string;
  name: string;
  cols: number;
  rows: number;
  stations: StationDef[];
  chefSpawns: Vec[];
  durationSec: number;
  /** Recipe ids that can be ordered in this level. */
  recipes: string[];
  /** Seconds a customer waits before leaving. */
  patienceSec: number;
  firstTicketSec: number;
  spawnIntervalSec: number;
  /** The last rushSec seconds spawn faster and pay double tips. */
  rushSec: number;
  rushSpawnIntervalSec: number;
  maxOpenTickets: number;
  /** Score needed for 1, 2 and 3 stars. */
  starScores: [number, number, number];
}

/** Scoring tunables, shared by every level for now. */
export interface ScoringDef {
  /** Maximum tip, paid when a ticket is served instantly. Scales down with patience used. */
  tipMax: number;
  /** Bonus per ingredient pulled inside its golden window. */
  perfectBonus: number;
  /** Streak multiplier is min(multiplierCap, 1 + streak). */
  multiplierCap: number;
}
