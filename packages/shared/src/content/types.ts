/** A position on the truck grid. Integer for stations, fractional for a moving chef. */
export interface Vec {
  x: number;
  y: number;
}

/** Stations that cook food unattended (a timer that runs, then a burn window). */
export type HeatStationKind = 'grill' | 'fryer' | 'toaster' | 'oven';

/** Stations that combine ingredients into a new one; their rules live in `content/machines.ts`. */
export type MachineStationKind = 'tap' | 'blender' | 'pizzaTable';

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
  /**
   * An optional extra cut for a ready ingredient (a baked pizza into slices). The ingredient is
   * already plateable as it is; putting it on a board and cutting it turns it into `into`, which is
   * what a recipe asks for when it wants the sliced version.
   */
  slice?: SliceDef;
}

/** The optional cut of a ready ingredient into another ingredient. */
export interface SliceDef {
  /** Ingredient id the item becomes once cut. */
  into: string;
  /** Seconds of a chef standing at the board. */
  chopSec: number;
}

export interface RecipeDef {
  id: string;
  name: string;
  /** Ingredient ids that must be on the plate, in any order. */
  items: string[];
  /** Base points for serving the dish. */
  value: number;
  /**
   * Ordered assembly: the plate must be built layer by layer in `order`, bottom first. A wrong
   * ingredient on top is refused. Absent on every older recipe (any order, as before).
   */
  ordered?: boolean;
  /** Required layer order of an ordered recipe: the same ingredient ids as `items`, bottom first. */
  order?: string[];
}

/** Power stations: the generator is the scenery that supplies power, the fuse box is where a blown fuse is reset. */
export type PowerStationKind = 'generator' | 'fuseBox';

export type StationKind = DispenserKind | 'counter' | 'extinguisher' | HeatStationKind | MachineStationKind | PowerStationKind | 'board' | 'plateRack' | 'hatch' | 'trash' | 'sink' | 'cart';

/** Optional extra difficulty systems a level switches on. Weights live in `content/difficulty.ts`. */
export type TwistId = 'modifiers' | 'regulars' | 'power' | 'fire' | 'movingTruck' | 'dirtyPlates' | 'waves' | 'combos' | 'movers';

export interface StationDef {
  id: string;
  kind: StationKind;
  pos: Vec;
  /** Crates and sauce dispensers only: the ingredient they hand out. */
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

/** One bundle a combo ticket may ask for: 2-3 recipes served separately, picked by weight. */
export interface ComboOption {
  /** Recipe ids, 2 or 3 of them (repeats allowed). Each must be in the level's `recipes`. */
  recipes: string[];
  /** Relative chance of this bundle among the level's options. Above 0. */
  weight: number;
}

/** Level data that switches combo tickets on. Absent means no combos and no extra RNG use. */
export interface ComboConfig {
  options: ComboOption[];
  /** Chance (0-1) that a new ordinary ticket becomes a combo, when the cap allows. */
  chance: number;
  /** Most combo tickets open at once. */
  maxOpen: number;
}

/**
 * How many plates a level owns in total (decision 0011): `base + perChef x chefs`. Plates in play
 * (held, on counters) and plates in the racks add up to this, always.
 */
export interface PlateSupply {
  /** Plates that exist whatever the party size. */
  base: number;
  /** Extra plates per chef, so a bigger crew is never short of plates for its hands. */
  perChef: number;
}

/**
 * One burst of orders. `count` customers arrive, the first at `startSec` and then one every
 * `intervalSec`. Between bursts nobody arrives: a calm gap to prep in.
 */
export interface WaveDef {
  /** Second of the level at which the first customer of the burst arrives. */
  startSec: number;
  /** Seconds between customers inside the burst. */
  intervalSec: number;
  /** Customers in the burst. */
  count: number;
}

/**
 * The generator of a level (switched on by this block being present, never by a level number).
 * Heavy stations draw power while active; over `capacity` the fuse blows and every station that
 * has a draw pauses (food is never lost or burnt) until a chef resets the fuse box.
 */
export interface PowerConfig {
  /** Power units the generator supplies. `Infinity` means the fuse can never blow (a future Chill mode). */
  capacity: number;
  /** Units each station kind draws while it is active (cooking or working). Kinds not listed draw nothing. */
  draws: Partial<Record<StationKind, number>>;
  /** Seconds a chef must stay at the fuse box to reset it. */
  resetSec: number;
  /** The HUD meter warns when the load reaches this fraction of the capacity (presentation only). */
  warnAt: number;
}

/** Which way a moving truck turns; things that slide go this way. */
export type TruckDir = 'left' | 'right' | 'up' | 'down';

/** One scheduled turn of a moving truck. Fixed data: no randomness. */
export interface TruckTurn {
  /** Second of the level at which the truck turns. */
  atSec: number;
  dir: TruckDir;
  /** Tiles an unsecured item slides (it stops at the last free counter). Defaults to 1. */
  strength?: number;
}

/**
 * The moving truck of a level (switched on by this block being present, never by a level number).
 * At each scheduled turn, loose things lying on plain counters slide towards the turn, one tile
 * per strength step, onto the next counter if it is free (otherwise they stay). Nothing is ever
 * lost or burnt. Things in hands, on heat or machine stations, boards and racks are secure.
 */
export interface TruckConfig {
  /** The turns, in any order. */
  turns: TruckTurn[];
  /** Seconds of telegraph (sway, tone) before each turn. */
  warnSec: number;
  /** An upgrade hook (data only for now): when true plates on counters are secure and never slide. */
  plateClips?: boolean;
}

/** What a mover is: a rail cart that carries a `cart` station between stops, or a wandering cat (obstacle only). */
export type MoverKind = 'cart' | 'cat';

/**
 * A moving thing on the floor (decision 0014, moving obstacles). Its position is a pure function
 * of the tick (see engine/movers.ts): it dwells `dwellTicks` at each stop, then takes
 * `travelTicks` to the next stop, forever. `phase` shifts the whole cycle so two movers need not
 * start together. Every leg between neighbouring stops must be a straight line of floor tiles.
 */
export interface MoverDef {
  id: string;
  kind: MoverKind;
  /** Stops in order. A `pingPong` path goes there and back; otherwise it loops back to the first stop. */
  path: Vec[];
  /** True: 0,1,2,1,0,... False: 0,1,2,0,1,2,... */
  pingPong: boolean;
  /** Ticks standing still at each stop. */
  dwellTicks: number;
  /** Ticks to travel one leg between two stops. */
  travelTicks: number;
  /** Ticks added to the clock before looking up the position (offsets the cycle). */
  phase: number;
  /**
   * Id of a `cart` station that rides this mover (its `pos` must equal the first stop). The cart
   * is only usable while it dwells at a stop; while it travels, a tap on it waits.
   */
  rider?: string;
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
  /** Plates in the level. Leave out for the default: `maxOpenTickets` plus one per chef. */
  plates?: PlateSupply;
  /**
   * Dirty plates (decision 0014-dirty-plates): a served or thrown-out plate returns dirty instead of clean and
   * must be washed at a `sink` station. The level must have a sink. Leave out for clean-plate levels.
   */
  dirtyPlates?: boolean;
  /** Ticket twists. Leave out for a plain level (no twists, no extra RNG use). */
  modifiers?: ModifierConfig;
  /**
   * Combo tickets (2-3 dishes on one order). Leave out for none. Not supported together with
   * `regulars` (the level validator rejects it); a combo ticket is never twisted by `modifiers`.
   */
  combos?: ComboConfig;
  /** Score needed for 1, 2 and 3 stars. */
  starScores: [number, number, number];
  /** Regulars and VIPs. Absent on every level that does not use them (the engine then does nothing extra). */
  regulars?: RegularsConfig;
  /**
   * Spawn waves. When present they REPLACE the normal spawn schedule (spawnIntervalSec and the
   * rush interval are not used for timing); the first wave must start at `firstTicketSec`.
   * Absent on every other level, which then draws exactly the random numbers it always did.
   */
  waves?: WaveDef[];
  /** The generator and fuse. Absent on every level without power (the engine then does nothing extra). */
  power?: PowerConfig;
  /** Systems that make this level harder than its layout alone (see TwistId). Data only. */
  twists?: TwistId[];
  /** Fire and the extinguisher. Absent on every level without fire (burnt food then only burns, never ignites). */
  fire?: FireConfig;
  /** The moving truck: scheduled turns that slide loose things on counters. Absent on every level without it. */
  truck?: TruckConfig;
  /**
   * Moving obstacles (rail carts, wandering cats). Absent on every other level, so the engine
   * then does nothing extra. Positions derive from the tick only: no state, no RNG.
   */
  movers?: MoverDef[];
  /** Marks a deliberately easier level after a hard one, so the difficulty ordering test allows it. */
  breather?: boolean;
}

/** VIP rules of a level. A VIP is a rare, impatient, big-tipping customer. */
export interface VipConfig {
  /** Persona ids (see VIP_PERSONAS) that may show up. */
  personas: string[];
  /** Chance, per spawned order, that it is a VIP. 0 to 1. */
  chance: number;
  /** At most this many VIPs over the whole level. Omit for no cap. At most one is ever open at a time. */
  maxPerLevel?: number;
  /** Multiplier on the level's patience for a VIP. Below 1 means a shorter fuse. */
  patienceMult: number;
}

/** Regulars and VIPs of one level. Enabled by being present, never by a level number. */
export interface RegularsConfig {
  /** Persona ids (see REGULAR_PERSONAS) that may show up. Each favourite must be in the level's recipes. */
  regulars: string[];
  /** Chance, per spawned order, that it is a regular's favourite. 0 to 1. */
  regularChance: number;
  /** Optional VIPs. */
  vip?: VipConfig;
}

/** A returning customer with a favourite order. Pure data for the future renderer and UI. */
export interface RegularPersonaDef {
  id: string;
  name: string;
  /** Look id for the renderer (plain data; no art exists yet). */
  look: string;
  /** The dish this regular always orders. */
  favouriteRecipeId: string;
}

/** A rare big-tipper. Orders any recipe of the level. */
export interface VipPersonaDef {
  id: string;
  name: string;
  /** Look id for the renderer (plain data; no art exists yet). */
  look: string;
}

/** One loyalty tier: once a regular has been served this many times, they tip a little more. */
export interface LoyaltyTier {
  /** Times served well earlier in the run needed to reach this tier. */
  minServed: number;
  /** Added to the regular tip multiplier. */
  extraTipMult: number;
}

/** Tunables of regulars and VIPs, shared by every level. */
export interface RegularsTuning {
  /** A regular's tip is the normal tip times this (1.5 adds half the tip as a bonus). At least 1. */
  regularTipMult: number;
  /** Loyalty tiers, ascending by minServed. The highest reached applies. */
  loyaltyTiers: LoyaltyTier[];
  /** A VIP's tip is the normal tip times this. */
  vipTipMult: number;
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

/**
 * Fire of one level, switched on by being present (never by a level number). A heat station whose
 * burnt food is left alone smokes, then ignites; a fire that is ignored spreads to a neighbouring
 * heat station; a chef puts fires out at the extinguisher. Fire never hurts chefs or plates.
 */
export interface FireConfig {
  /** Seconds a burnt item may sit on the heat before the station ignites (counted from burning). */
  igniteAfterSec: number;
  /** Smoke, a warning tone and a wobble start this many seconds before ignition. Less than igniteAfterSec. */
  warnSec: number;
  /** Seconds a fire burns before it spreads to the next adjacent heat station (and again every such interval). */
  spreadAfterSec: number;
  /** Seconds after one use before the extinguisher can be used again. */
  extinguisherCooldownSec: number;
}
