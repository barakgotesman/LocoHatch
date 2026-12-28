/**
 * Holds the running animations of one game. It watches engine states (and the few events a state
 * cannot show, such as a refused tap) and records when things started; the React components read
 * those times every frame. It never changes game state and never delays a command.
 */
import type { GameEvent, GameState, LevelDef, StationDef, Thing } from '@loco/shared';
import type { GameHost } from '../../features/play/host';
import { STATION, isHeatStation } from '../ids';
import { stationTop } from '../models/stations';
import { diffCues } from './cues';
import type { Cue, TransferCue } from './cues';
import { SHAPE, createPool, emit } from './particles';
import type { Burst } from './particles';
import { MS } from './timing';

/** A moving copy of an item, drawn by the animation layer. */
export interface Ghost {
  id: number;
  cue: TransferCue;
  start: number;
  /** When the flight to its destination ends. */
  land: number;
  /** When it disappears (later than `land` only for the plate sliding out). */
  end: number;
}

/** What a destination shows while an item is still in the air, and when it lands. */
export interface Arrival {
  before: Thing | null;
  land: number;
}

/** Times of a chef's running effects, ms. */
export interface ChefFx {
  reachAt: number;
  shakeAt: number;
  chopUntil: number;
  faceUntil: number;
  faceAngle: number;
  /** Next time a dash puff is due. */
  puffAt: number;
  /** When the chef last served a dish, and when something last went wrong (burnt food, a customer lost). */
  cheerAt: number;
  winceAt: number;
}

/** Times of a station's running effects, ms. */
export interface StationFx {
  flipAt: number;
  dipAt: number;
  shudderAt: number;
  popAt: number;
  chopUntil: number;
  /** Next time a sizzle spatter or knife crumb is due. */
  spatterAt: number;
}

/** A customer on the way out. */
export interface Leaver {
  id: number;
  ticketId: number;
  slot: number;
  happy: boolean;
  start: number;
}

const NEVER = -1e9;
/** A chopping tick keeps the knife going this long; covers the gap between co-op snapshots. */
const CHOP_HOLD_MS = 260;

const GOLD = [0xffc857, 0xffe08a];

/** Particle looks. */
export const BURSTS = {
  crumbs: { shape: SHAPE.bit, count: 3, colors: [0x7cc142, 0xe8432e, 0xfff1d0], size: 0.05, spread: 0.9, up: 1.5, gravity: 7, life: 0.4 },
  spatter: { shape: SHAPE.bit, count: 2, colors: [0xffe9a8, 0xffffff], size: 0.035, spread: 0.7, up: 1.4, gravity: 6, life: 0.3 },
  done: { shape: SHAPE.star, count: 6, colors: GOLD, size: 0.12, spread: 1.1, up: 1.6, gravity: 3, life: 0.6 },
  burnt: { shape: SHAPE.bit, count: 14, colors: [0x1b1b20, 0x44414a, 0xff6a2b], size: 0.1, spread: 0.8, up: 1.8, gravity: 1.5, life: 0.8 },
  dust: { shape: SHAPE.bit, count: 8, colors: [0xd9d4c8, 0x8fa59a], size: 0.08, spread: 1.1, up: 1.1, gravity: 4, life: 0.45 },
  dash: { shape: SHAPE.bit, count: 1, colors: [0xffffff], size: 0.09, spread: 0.3, up: 0.5, gravity: 0, life: 0.35 },
  coins: { shape: SHAPE.coin, count: 8, colors: GOLD, size: 0.15, spread: 1.2, up: 4, gravity: 9, life: 0.85 },
  /** The pop when food is pulled inside its golden window: a few stars, then the item carries its own star. */
  perfect: { shape: SHAPE.star, count: 5, colors: [0xffffff, 0xffd23f], size: 0.11, spread: 0.9, up: 2.2, gravity: 4, life: 0.6 },
  stars: { shape: SHAPE.star, count: 8, colors: [0xffffff, 0xffd23f], size: 0.16, spread: 2, up: 2.8, gravity: 4, life: 0.8 },
  sweat: { shape: SHAPE.bit, count: 3, colors: [0x7fd4ff, 0xffffff], size: 0.07, spread: 0.35, up: 1.3, gravity: 5, life: 0.55 },
  angry: { shape: SHAPE.bit, count: 8, colors: [0xe8432e, 0x6b6470], size: 0.1, spread: 0.7, up: 1.6, gravity: 2, life: 0.7 },
} as const satisfies Record<string, Burst>;

/** Animation state of one game. */
export class Director {
  readonly pool = createPool();
  ghosts: Ghost[] = [];
  leavers: Leaver[] = [];
  /** Bumped when `ghosts` or `leavers` changes, so React knows to re-render them. */
  version = 0;
  reduced = false;

  private seen: GameState;
  private readonly level: LevelDef;
  private readonly arrivals = new Map<string, Arrival>();
  private readonly chefs = new Map<number, ChefFx>();
  private readonly stations = new Map<string, StationFx>();
  private readonly born = new Map<number, number>();
  private nextId = 1;

  /**
   * @param state - the state at the time of creation; nothing before it is animated
   * @param level - level layout
   */
  constructor(state: GameState, level: LevelDef) {
    this.seen = state;
    this.level = level;
  }

  /**
   * Effect times of a chef.
   * @param id - chef
   * @returns the mutable record
   */
  chef(id: number): ChefFx {
    let fx = this.chefs.get(id);
    if (!fx) {
      fx = { reachAt: NEVER, shakeAt: NEVER, chopUntil: NEVER, faceUntil: NEVER, faceAngle: 0, puffAt: 0, cheerAt: NEVER, winceAt: NEVER };
      this.chefs.set(id, fx);
    }
    return fx;
  }

  /**
   * Effect times of a station.
   * @param id - station
   * @returns the mutable record
   */
  station(id: string): StationFx {
    let fx = this.stations.get(id);
    if (!fx) {
      fx = { flipAt: NEVER, dipAt: NEVER, shudderAt: NEVER, popAt: NEVER, chopUntil: NEVER, spatterAt: 0 };
      this.stations.set(id, fx);
    }
    return fx;
  }

  /**
   * Pending or recent landing at a chef's hands (`c:<n>`) or a station (`s:<id>`).
   * @param key - destination
   * @returns the arrival, if any
   */
  arrival(key: string): Arrival | undefined {
    return this.arrivals.get(key);
  }

  /**
   * When a customer stepped up.
   * @param ticketId - its ticket
   * @returns ms, long ago if unknown
   */
  customerBorn(ticketId: number): number {
    return this.born.get(ticketId) ?? NEVER;
  }

  /**
   * Look at the latest state. Safe to call many times: only a new state does work.
   * @param state - latest engine state
   * @param now - ms
   */
  sync(state: GameState, now: number): void {
    if (state === this.seen) return;
    const prev = this.seen;
    this.seen = state;
    for (const cue of diffCues(prev, state, this.level)) this.play(cue, now);
  }

  /**
   * React to events the state alone cannot show.
   * @param events - engine events
   * @param now - ms
   */
  notify(events: readonly GameEvent[], now: number): void {
    for (const e of events) {
      if (e.type === 'blocked' || e.type === 'rejected') this.chef(e.chef).shakeAt = now;
    }
  }

  /**
   * Drop finished ghosts and leavers.
   * @param now - ms
   */
  prune(now: number): void {
    for (const g of this.ghosts) {
      if (now < g.end) continue;
      this.ghosts = this.ghosts.filter((x) => now < x.end);
      this.version++;
      break;
    }
    for (const l of this.leavers) {
      if (now < l.start + MS.leave) continue;
      this.leavers = this.leavers.filter((x) => now < x.start + MS.leave);
      this.version++;
      break;
    }
  }

  /**
   * Burst above a station's surface.
   * @param burst - which
   * @param station - where
   * @param lift - height above the surface
   */
  burstAt(burst: Burst, station: StationDef, lift = 0.15): void {
    emit(this.pool, burst, station.pos.x, stationTop(station.kind) + lift, station.pos.y, this.reduced);
  }

  /**
   * Start the animations of one cue.
   * @param cue - what changed
   * @param now - ms
   */
  private play(cue: Cue, now: number): void {
    switch (cue.type) {
      case 'transfer':
        this.transfer(cue, now);
        break;
      case 'cooked':
        if (cue.station.kind === STATION.grill) this.station(cue.station.id).flipAt = now;
        else this.station(cue.station.id).popAt = now;
        this.burstAt(BURSTS.done, cue.station, 0.25);
        break;
      case 'burnt':
        this.station(cue.station.id).shudderAt = now;
        this.burstAt(BURSTS.burnt, cue.station);
        this.wince(now, cue.station);
        break;
      case 'chopped':
        this.station(cue.station.id).popAt = now;
        this.burstAt(BURSTS.done, cue.station, 0.25);
        break;
      case 'heatStarted':
        // The dip starts when the food lands, not when it leaves the hands.
        this.station(cue.station.id).dipAt = now + (this.reduced ? 0 : MS.flight);
        break;
      case 'chopping': {
        this.station(cue.station.id).chopUntil = now + CHOP_HOLD_MS;
        const fx = this.chef(cue.chef);
        fx.chopUntil = now + CHOP_HOLD_MS;
        this.face(fx, cue.chef, cue.station, now + CHOP_HOLD_MS);
        break;
      }
      case 'served':
        this.burstAt(BURSTS.coins, cue.station, 0.4);
        if (cue.perfect) this.burstAt(BURSTS.stars, cue.station, 0.6);
        break;
      case 'customerNew':
        this.born.set(cue.ticketId, now);
        break;
      case 'customerLeft':
        this.born.delete(cue.ticketId);
        // A customer walking out breaks the streak: everybody winces.
        if (!cue.happy) this.wince(now, null);
        this.leavers = [...this.leavers, { id: this.nextId++, ticketId: cue.ticketId, slot: cue.slot, happy: cue.happy, start: now }];
        this.version++;
        break;
    }
  }

  /**
   * Something went wrong: the chef nearest the station (or everybody, with no station) winces.
   * @param now - ms
   * @param station - where it happened, or null for the whole team
   */
  private wince(now: number, station: StationDef | null): void {
    let best = -1;
    let bestDist = Infinity;
    for (const c of this.seen.chefs) {
      if (station) {
        const d = Math.hypot(c.pos.x - station.pos.x, c.pos.y - station.pos.y);
        if (d < bestDist) {
          bestDist = d;
          best = c.id;
        }
      } else this.chef(c.id).winceAt = now;
    }
    if (station && best >= 0) this.chef(best).winceAt = now;
  }

  /**
   * Turn a chef to a station for a moment.
   * @param fx - the chef's effects
   * @param chefId - which chef
   * @param station - what to face
   * @param until - ms
   */
  private face(fx: ChefFx, chefId: number, station: StationDef, until: number): void {
    const pos = this.seen.chefs[chefId]?.pos;
    if (!pos) return;
    fx.faceAngle = Math.atan2(station.pos.x - pos.x, station.pos.y - pos.y);
    fx.faceUntil = until;
  }

  /**
   * Grab, set down, plate, trash or serve: reach, turn and fly the item.
   * @param cue - the transfer
   * @param now - ms
   */
  private transfer(cue: TransferCue, now: number): void {
    const fx = this.chef(cue.chef);
    fx.reachAt = now;
    // Handing a dish over the hatch makes the server cheer.
    if (cue.kind === 'serve') fx.cheerAt = now;
    this.face(fx, cue.chef, cue.station, now + MS.face);
    // A perfect pull from a heat station: a short star pop where it came off (the item then carries
    // its own star, so the cue is never colour alone).
    if (cue.kind === 'take' && isHeatStation(cue.station.kind) && (cue.item.kind === 'plate' ? cue.item.items : [cue.item.item]).some((i) => i.perfect)) {
      this.burstAt(BURSTS.perfect, cue.station, 0.3);
    }
    // Whatever was still landing at either end is no longer what is there.
    this.arrivals.delete(`c:${cue.chef}`);
    this.arrivals.delete(`s:${cue.station.id}`);

    const land = now + (this.reduced ? 0 : MS.flight);
    if (cue.to === 'chef') this.arrivals.set(`c:${cue.chef}`, { before: cue.before, land });
    if (cue.to === 'station') {
      this.arrivals.set(`s:${cue.station.id}`, { before: cue.before, land });
      if (isHeatStation(cue.station.kind)) this.station(cue.station.id).spatterAt = land;
    }
    if (this.reduced) {
      // No flight to watch: the dust alone says it went into the bin (otherwise the ghost raises it on landing).
      if (cue.kind === 'trash') this.burstAt(BURSTS.dust, cue.station, 0.1);
      return;
    }
    const end = land + (cue.kind === 'serve' ? MS.slide : 0);
    this.ghosts = [...this.ghosts, { id: this.nextId++, cue, start: now, land, end }];
    this.version++;
  }
}

const directors = new WeakMap<GameHost, Director>();

/**
 * The director of a game, created on first use.
 * @param host - running game
 * @returns its director
 */
export function getDirector(host: GameHost): Director {
  let d = directors.get(host);
  if (!d) {
    d = new Director(host.state, host.level);
    directors.set(host, d);
  }
  return d;
}

/**
 * Feed engine events to the animations of a game.
 * @param host - running game
 * @param events - events of this tick
 */
export function animateEvents(host: GameHost, events: readonly GameEvent[]): void {
  if (events.length > 0) getDirector(host).notify(events, performance.now());
}
