/** A position on the truck grid. Integer for stations, fractional for a moving chef. */
export interface Vec {
  x: number;
  y: number;
}

/** Stations that cook food unattended (a timer that runs, then a burn window). */
export type HeatStationKind = 'grill' | 'fryer' | 'toaster';

/** Stations that combine ingredients into a new one; their rules live in `content/machines.ts`. */
export type MachineStationKind = 'tap' | 'blender';

/** Stations that hand out one ingredient from an endless supply. */
export type DispenserKind = 'crate' | 'sauce';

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

/** One preparation step of an ingredient: cut it on a board, or heat it on a heat station. */
export type ProcessStep = ({ kind: 'cook' } & CookDef) | ({ kind: 'chop' } & ChopDef);

export interface IngredientDef {
  id: string;
  name: string;
  /** Present only for ingredients that must be cooked before they can be plated. */
  cook?: CookDef;
  /** Present only for ingredients that must be chopped before they can be plated. */
  chop?: ChopDef;
  /**
   * Ordered preparation steps, for ingredients that need more than one (chop, then fry). When
   * absent the legacy `chop` / `cook` fields above are the steps. At most one cook step, so an
   * item's single cook state stays unambiguous.
   */
  steps?: ProcessStep[];
}

export interface RecipeDef {
  id: string;
  name: string;
  /** Ingredient ids that must be on the plate, in any order. */
  items: string[];
  /** Base points for serving the dish. */
  value: number;
}

export type StationKind = DispenserKind | 'counter' | HeatStationKind | MachineStationKind | 'board' | 'plateRack' | 'hatch' | 'trash';

/** Optional extra difficulty systems a level switches on. Weights live in `content/difficulty.ts`. */
export type TwistId = 'modifiers' | 'regulars' | 'power' | 'fire' | 'movingTruck';

export interface StationDef {
  id: string;
  kind: StationKind;
  pos: Vec;
  /** Crates and sauce dispensers only: the ingredient they hand out. */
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
  /** Systems that make this level harder than its layout alone (see TwistId). Data only. */
  twists?: TwistId[];
  /** Marks a deliberately easier level after a hard one, so the difficulty ordering test allows it. */
  breather?: boolean;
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
