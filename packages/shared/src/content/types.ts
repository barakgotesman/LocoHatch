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

/** The kinds of ticket twist. See content/modifiers.ts for their tunables. */
export type ModifierKind = 'extra' | 'remove' | 'wellDone' | 'special';

/** A twist on one ticket, as stored on the ticket. Ingredient fields are fixed when it spawns. */
export type TicketModifier =
  | { kind: 'extra'; ingredient: string }
  | { kind: 'remove'; ingredient: string }
  | { kind: 'wellDone'; ingredient: string }
  | { kind: 'special' };

/** Tunables of one modifier kind. */
export interface ModifierDef {
  kind: ModifierKind;
  name: string;
  /** Multiplies the recipe's base value. */
  valueMult: number;
  /** Flat points added to the recipe value after the multiplier. */
  valueBonus: number;
  /** Multiplies the level's customer patience for this ticket. */
  patienceMult: number;
  /** wellDone only: seconds before burning in which a pulled item counts as well done. */
  wellDoneWindowSec?: number;
}

/** Level data that switches ticket twists on. Absent on a level means no twists at all. */
export interface ModifierConfig {
  /** Which kinds may appear in this level. */
  allowed: ModifierKind[];
  /** Chance (0-1) that a new ticket gets a twist, when the cap allows. */
  chance: number;
  /** Most twisted tickets open at once. */
  maxOpen: number;
  /** Ingredient ids an `extra` ticket may ask for on top of the recipe. */
  extraIngredients?: string[];
  /** Ingredient ids a `remove` ticket may leave out (only when the recipe has them). */
  removable?: string[];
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
  /** Ticket twists. Leave out for a plain level (no twists, no extra RNG use). */
  modifiers?: ModifierConfig;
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
