import type { AwardResult } from '../content/awards.js';
import type { TicketModifier, TruckDir, Vec } from '../content/types.js';

export type CookState = 'raw' | 'cooked' | 'burnt';

/** One ingredient instance somewhere in the truck. */
export interface IngredientItem {
  id: string;
  cook: CookState;
  /** True if it was pulled from the heat inside its golden window. */
  perfect: boolean;
  /** True once it has been cut on a board. Only meaningful for ingredients with a ChopDef. */
  chopped: boolean;
  /** Set only when pulled from the heat in the well-done window, on levels with ticket twists. */
  wellDone?: boolean;
  /**
   * Preparation steps finished so far. Present only on ingredients that declare `steps`
   * (chains); single-step ingredients derive their progress from `cook` and `chopped`, so old
   * states are unchanged.
   */
  stage?: number;
}

/** Anything a chef can hold or a counter can carry: a loose ingredient or a plate. */
export type Thing =
  | { kind: 'ingredient'; item: IngredientItem }
  | { kind: 'plate'; items: IngredientItem[] };

/** Runtime state of one station; the static layout lives in the level data. */
export interface StationState {
  thing: Thing | null;
  /** Ticks of work on the current thing: time on the heat (grill) or time chopped (board). */
  progressTicks: number;
  /**
   * Machines only: ingredients loaded so far. The result appears in `thing` when the work is
   * done. Absent on every other station, so old states are unchanged.
   */
  inputs?: IngredientItem[];
  /**
   * Heat stations on a level with fire: ticks this station has been burning. Absent when it is
   * not on fire. While present the station cannot be used and its cooking is frozen.
   * On an extinguisher station `progressTicks` is the cooldown still left.
   */
  fire?: number;
}

export type Action = { kind: 'station'; stationId: string } | { kind: 'move'; to: Vec; dash?: boolean };

export interface ChefState {
  id: number;
  /** Fractional while walking; always on a tile centre when idle. */
  pos: Vec;
  /** Tiles still to walk, next one first. */
  path: Vec[];
  queue: Action[];
  held: Thing | null;
  /** True while walking the path of a dash. */
  dashing: boolean;
  /** Ticks until the next dash may start. */
  dashCooldownTicks: number;
}

/** Who is at the hatch, when the order comes from a regular or a VIP. Absent for ordinary customers. */
export interface CustomerRef {
  personaId: string;
  kind: 'regular' | 'vip';
}

/**
 * The parts of a combo ticket. `recipes` and `done` are parallel; a part is ticked off when a plate
 * for it is served. Present only on tickets of levels with `combos`.
 */
export interface ComboState {
  recipes: string[];
  done: boolean[];
}

export interface Ticket {
  id: number;
  recipeId: string;
  patienceTicks: number;
  remainingTicks: number;
  /** Ticket twist, present only on levels that enable modifiers. */
  modifier?: TicketModifier;
  /**
   * Combo ticket parts. When present, `recipeId` is the first part (for readers that only know
   * single dishes) and the ticket is never twisted and never belongs to a regular or VIP.
   */
  combo?: ComboState;
  /** Regulars and VIPs only (levels with a `regulars` block). */
  customer?: CustomerRef;
}

/** Regulars bookkeeping. Present only on levels that enable regulars. */
export interface CustomerState {
  /** Times each regular was served earlier in the run, by persona id. */
  loyalty: Record<string, number>;
  /** How many VIPs have arrived so far, for the per-level cap. */
  vipsArrived: number;
}

export interface GameStats {
  served: number;
  expired: number;
  trashed: number;
  bestStreak: number;
  /** Regulars served this run. Present only on levels that enable regulars. */
  regularsServed?: number;
  /** VIPs served this run. Present only on levels that enable regulars. */
  vipsServed?: number;
}

/**
 * Small per-chef tallies, used only for the end-of-level awards. They never feed back into the
 * rules. Counters are plain integers, so state stays JSON and replays stay identical.
 */
export interface ChefStats {
  /** Ingredients this chef finished cutting. */
  chops: number;
  /** Times this chef put something onto a plate (any station). */
  plated: number;
  /** Plates this chef delivered to the hatch for a waiting order. */
  served: number;
  /** Golden-window items on plates this chef served. */
  perfect: number;
  /** Things this chef left on a counter that a teammate then picked up. */
  passed: number;
  /** Burnt food this chef cleared into the trash. */
  burntTrashed: number;
  /** Fires put out. Only incremented by levels that have fire; absent in older states. */
  fires?: number;
}

/** Fuse state. Present only on levels with a generator, so every other level's state is unchanged. */
export interface PowerState {
  /** True while the fuse is blown: stations that draw power are paused. */
  blown: boolean;
  /** Ticks of reset work done at the fuse box so far (attended, like chopping). */
  resetTicks: number;
}

export interface GameState {
  levelId: string;
  tick: number;
  phase: 'playing' | 'finished';
  /** Seeded RNG state. Same seed and same commands always replay the same game. */
  rng: number;
  chefs: ChefState[];
  stations: Record<string, StationState>;
  /** Plates in the racks (the shared pool). Plates in hands and on stations are the rest of the level's total. */
  plates: number;
  /**
   * Dirty plates waiting at the sink. Present only on levels with `dirtyPlates`, so every other
   * level's state is unchanged. Clean pool + dirty + plates in hands and on stations = the level's total.
   */
  dirty?: number;
  /** Open tickets, oldest first. */
  tickets: Ticket[];
  nextTicketId: number;
  nextSpawnTick: number;
  score: number;
  streak: number;
  stats: GameStats;
  /** One entry per chef, same order as `chefs`. Award tallies only. */
  chefStats: ChefStats[];
  /** Counter id -> chef who last put something there; lets a teammate's pickup count as a pass. */
  placedBy: Record<string, number>;
  /** Regulars and VIPs bookkeeping. Present only on levels that enable regulars. */
  customers?: CustomerState;
  /** Fuse state. Present only on levels that have a generator. */
  power?: PowerState;
}

/** What a player asks for. Intents only: never positions or scores. */
export type Command =
  | { type: 'tapStation'; chef: number; stationId: string }
  | { type: 'tapFloor'; chef: number; to: Vec }
  | { type: 'clearQueue'; chef: number }
  /** Double-tap on the floor: dash there. Upgrades a walk to the same tile if one is queued. */
  | { type: 'dash'; chef: number; to: Vec };

/** `noPlates`: the rack is empty. `plateUsed`: a plate with food on it cannot go back to the rack. */
export type BlockReason = 'handsFull' | 'handsEmpty' | 'unreachable' | 'queueFull' | 'invalid' | 'cantPlate' | 'noPlates' | 'plateUsed' | 'onFire' | 'recharging';

/** Facts about what just happened, for sound, haptics and effects. They never change the rules. */
export type GameEvent =
  | { type: 'took'; chef: number; stationId: string }
  | { type: 'placed'; chef: number; stationId: string }
  | { type: 'plated'; chef: number; stationId: string }
  | { type: 'trashed'; chef: number; burnt: boolean }
  /** An empty plate went back to a rack. */
  | { type: 'plateReturned'; chef: number; stationId: string }
  /** A chef finished washing a plate at the sink: it is back in the racks, clean. */
  | { type: 'plateWashed'; chef: number; stationId: string }
  | {
      type: 'served';
      chef: number;
      ticketId: number;
      points: number;
      tip: number;
      perfect: number;
      multiplier: number;
      inOrder: boolean;
      /** Present only when the served ticket had a twist. */
      modifier?: TicketModifier;
      /** Present only when a combo ticket was finished: how many parts it had. */
      parts?: number;
    }
  /**
   * One part of a combo ticket was served and the ticket stays open. The last part emits `served`
   * (with `parts`) instead. `points` covers this part's own value and perfect bonus only.
   */
  | { type: 'comboPart'; chef: number; ticketId: number; part: number; recipeId: string; points: number; remaining: number }
  | { type: 'rejected'; chef: number }
  /** An ingredient was refused because it is not the next layer of any ordered dish on the menu. */
  | { type: 'layerRejected'; chef: number; stationId: string; ingredient: string }
  | { type: 'dashed'; chef: number }
  | { type: 'blocked'; chef: number; reason: BlockReason }
  | { type: 'cookStarted'; stationId: string }
  | { type: 'cooked'; stationId: string }
  | { type: 'burnt'; stationId: string }
  // Fire (only emitted on levels with a `fire` block). `smoking` is the telegraph before ignition.
  | { type: 'smoking'; stationId: string }
  /** `from` is the burning neighbour when the fire spread; absent when burnt food ignited by itself. */
  | { type: 'ignited'; stationId: string; from?: string }
  | { type: 'extinguished'; chef: number; stationId: string; extinguisherId: string }
  | { type: 'chopStarted'; chef: number; stationId: string }
  | { type: 'chopped'; stationId: string }
  | { type: 'workStarted'; stationId: string }
  | { type: 'workDone'; stationId: string }
  /** `modifier` is present only when the new ticket has a twist. */
  | { type: 'ticketNew'; ticketId: number; modifier?: TicketModifier; combo?: string[] }
  | { type: 'ticketExpired'; ticketId: number }
  /** A burst of orders arrives in `inSec` seconds (wave levels only): the cue to get ready. */
  | { type: 'waveIncoming'; wave: number; inSec: number }
  // Moving truck (only emitted on levels with a `truck` block). `turnIncoming` is the telegraph.
  | { type: 'turnIncoming'; turn: number; dir: TruckDir; inSec: number }
  /** The truck turned. `slid` is how many things moved to another counter (0 when nothing could). */
  | { type: 'truckTurned'; turn: number; dir: TruckDir; slid: number }
  // Regulars and VIPs (only emitted on levels that enable them).
  | { type: 'customerArrived'; ticketId: number; personaId: string; kind: 'regular' | 'vip' }
  | { type: 'regularServed'; ticketId: number; personaId: string; bonusTip: number; loyaltyTier: number; timesServed: number }
  | { type: 'vipServed'; ticketId: number; personaId: string; bonusTip: number }
  | { type: 'vipLeft'; ticketId: number; personaId: string }
  // Power (only emitted on levels with a generator).
  | { type: 'powerBlown'; load: number; capacity: number }
  | { type: 'powerReset'; chef: number }
  // Moving obstacles (only emitted on levels with `movers`). Cues only: positions come from the tick.
  /** A rail cart is about to leave: play the tick and show the ghost of where it is going. */
  | { type: 'moverWarn'; moverId: string; to: Vec }
  /** A rail cart just stopped and can be used. */
  | { type: 'moverArrived'; moverId: string }
  /** A chef was standing where a mover arrived and was moved to the nearest free tile (no penalty). */
  | { type: 'nudged'; chef: number }
  | { type: 'levelEnd'; score: number; stars: number; awards?: AwardResult[] };

export interface StepResult {
  state: GameState;
  events: GameEvent[];
}
