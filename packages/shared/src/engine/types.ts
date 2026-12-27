import type { Vec } from '../content/types.js';

export type CookState = 'raw' | 'cooked' | 'burnt';

/** One ingredient instance somewhere in the truck. */
export interface IngredientItem {
  id: string;
  cook: CookState;
  /** True if it was pulled from the heat inside its golden window. */
  perfect: boolean;
  /** True once it has been cut on a board. Only meaningful for ingredients with a ChopDef. */
  chopped: boolean;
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

export interface Ticket {
  id: number;
  recipeId: string;
  patienceTicks: number;
  remainingTicks: number;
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

export interface GameState {
  levelId: string;
  tick: number;
  phase: 'playing' | 'finished';
  /** Seeded RNG state. Same seed and same commands always replay the same game. */
  rng: number;
  chefs: ChefState[];
  stations: Record<string, StationState>;
  /** Open tickets, oldest first. */
  tickets: Ticket[];
  nextTicketId: number;
  nextSpawnTick: number;
  score: number;
  streak: number;
  stats: GameStats;
  /** Regulars and VIPs bookkeeping. Present only on levels that enable regulars. */
  customers?: CustomerState;
}

/** What a player asks for. Intents only: never positions or scores. */
export type Command =
  | { type: 'tapStation'; chef: number; stationId: string }
  | { type: 'tapFloor'; chef: number; to: Vec }
  | { type: 'clearQueue'; chef: number }
  /** Double-tap on the floor: dash there. Upgrades a walk to the same tile if one is queued. */
  | { type: 'dash'; chef: number; to: Vec };

export type BlockReason = 'handsFull' | 'handsEmpty' | 'unreachable' | 'queueFull' | 'invalid' | 'cantPlate';

/** Facts about what just happened, for sound, haptics and effects. They never change the rules. */
export type GameEvent =
  | { type: 'took'; chef: number; stationId: string }
  | { type: 'placed'; chef: number; stationId: string }
  | { type: 'plated'; chef: number; stationId: string }
  | { type: 'trashed'; chef: number; burnt: boolean }
  | {
      type: 'served';
      chef: number;
      ticketId: number;
      points: number;
      tip: number;
      perfect: number;
      multiplier: number;
      inOrder: boolean;
    }
  | { type: 'rejected'; chef: number }
  | { type: 'dashed'; chef: number }
  | { type: 'blocked'; chef: number; reason: BlockReason }
  | { type: 'cookStarted'; stationId: string }
  | { type: 'cooked'; stationId: string }
  | { type: 'burnt'; stationId: string }
  | { type: 'chopStarted'; chef: number; stationId: string }
  | { type: 'chopped'; stationId: string }
  | { type: 'ticketNew'; ticketId: number }
  | { type: 'ticketExpired'; ticketId: number }
  // Regulars and VIPs (only emitted on levels that enable them).
  | { type: 'customerArrived'; ticketId: number; personaId: string; kind: 'regular' | 'vip' }
  | { type: 'regularServed'; ticketId: number; personaId: string; bonusTip: number; loyaltyTier: number; timesServed: number }
  | { type: 'vipServed'; ticketId: number; personaId: string; bonusTip: number }
  | { type: 'vipLeft'; ticketId: number; personaId: string }
  | { type: 'levelEnd'; score: number; stars: number };

export interface StepResult {
  state: GameState;
  events: GameEvent[];
}
