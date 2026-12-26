/**
 * Turns the difference between two engine states into animation cues. Diffing state (instead of
 * only listening to events) works the same for this phone's chef and for teammates seen through
 * co-op snapshots, and does not care whether events arrive before or after the snapshot.
 * Read only: it describes what changed, it never decides what is allowed.
 */
import type { ChefState, GameState, IngredientItem, LevelDef, StationDef, Thing } from '@loco/shared';
import { STATION, THING, isHeatStation } from '../ids';

/** Something moving between hands and a station, or out of the game. */
export interface TransferCue {
  type: 'transfer';
  kind: 'take' | 'put' | 'plate' | 'trash' | 'serve';
  chef: number;
  station: StationDef;
  /** Where it ends up: the chef's hands, the station, or nowhere (trash and serve). */
  to: 'chef' | 'station' | 'gone';
  /** What visibly flies. */
  item: Thing;
  /** What the destination shows until the flight lands. */
  before: Thing | null;
}

/** Anything worth animating. */
export type Cue =
  | TransferCue
  | { type: 'cooked' | 'burnt' | 'chopped' | 'heatStarted'; station: StationDef }
  /** Work is progressing on a board; `chef` is the one cutting. */
  | { type: 'chopping'; station: StationDef; chef: number }
  | { type: 'served'; station: StationDef; perfect: boolean }
  | { type: 'customerNew'; ticketId: number }
  | { type: 'customerLeft'; ticketId: number; slot: number; happy: boolean };

/**
 * Items on a thing.
 * @param t - a thing or nothing
 * @returns its ingredients
 */
function itemsOf(t: Thing | null): IngredientItem[] {
  if (!t) return [];
  return t.kind === THING.plate ? t.items : [t.item];
}

/**
 * Whether a plate gained an ingredient.
 * @param a - before
 * @param b - after
 * @returns true when both are plates and `b` holds more
 */
function plateGrew(a: Thing | null, b: Thing | null): boolean {
  return a?.kind === THING.plate && b?.kind === THING.plate && b.items.length > a.items.length;
}

/**
 * The matching station closest to the chef, before or after the change. Snapshots can be a few
 * ticks apart, so the chef may already have walked on.
 * @param level - level layout
 * @param prev - chef before
 * @param next - chef after
 * @param match - which stations qualify
 * @returns the nearest match, or undefined
 */
function nearest(level: LevelDef, prev: ChefState, next: ChefState, match: (s: StationDef) => boolean): StationDef | undefined {
  let best: StationDef | undefined;
  let bestDist = Infinity;
  for (const s of level.stations) {
    if (!match(s)) continue;
    const d = Math.min(
      Math.hypot(s.pos.x - prev.pos.x, s.pos.y - prev.pos.y),
      Math.hypot(s.pos.x - next.pos.x, s.pos.y - next.pos.y),
    );
    if (d < bestDist) {
      best = s;
      bestDist = d;
    }
  }
  return best;
}

/**
 * The transfer, if any, behind a change in what one chef holds.
 * @param prev - earlier state
 * @param next - later state
 * @param level - level layout
 * @param i - chef index
 * @returns the cue, or null when nothing moved
 */
function chefTransfer(prev: GameState, next: GameState, level: LevelDef, i: number): TransferCue | null {
  const was = prev.chefs[i];
  const is = next.chefs[i];
  if (!was || !is) return null;
  const a = was.held;
  const b = is.held;
  const thingAt = (s: GameState, d: StationDef): Thing | null => s.stations[d.id]?.thing ?? null;
  const emptied = (d: StationDef) => !!thingAt(prev, d) && !thingAt(next, d);
  const find = (match: (d: StationDef) => boolean) => nearest(level, was, is, match);
  const cue = (
    kind: TransferCue['kind'],
    station: StationDef,
    to: TransferCue['to'],
    item: Thing,
    before: Thing | null,
  ): TransferCue => ({ type: 'transfer', kind, chef: i, station, to, item, before });

  if (!a && b) {
    const source =
      find(emptied) ??
      find((d) =>
        b.kind === THING.plate ? d.kind === STATION.plateRack : d.kind === STATION.crate && d.ingredient === b.item.id,
      );
    return source ? cue('take', source, 'chef', b, null) : null;
  }

  if (a && !b) {
    const filled = find((d) => !thingAt(prev, d) && !!thingAt(next, d));
    if (filled) return cue('put', filled, 'station', a, null);
    const onto = find((d) => plateGrew(thingAt(prev, d), thingAt(next, d)));
    if (onto) return cue('plate', onto, 'station', a, thingAt(prev, onto));
    if (next.stats.served > prev.stats.served && a.kind === THING.plate) {
      const hatch = find((d) => d.kind === STATION.hatch);
      if (hatch) return cue('serve', hatch, 'gone', a, null);
    }
    if (next.stats.trashed > prev.stats.trashed) {
      const bin = find((d) => d.kind === STATION.trash);
      if (bin) return cue('trash', bin, 'gone', a, null);
    }
    return null;
  }

  if (a && b && plateGrew(a, b)) {
    const added = itemsOf(b).at(-1)!;
    const source =
      find((d) => emptied(d) && itemsOf(thingAt(prev, d))[0]?.id === added.id) ??
      find((d) => d.kind === STATION.crate && d.ingredient === added.id);
    return source ? cue('plate', source, 'chef', { kind: THING.ingredient, item: added }, a) : null;
  }
  return null;
}

/**
 * Everything worth animating between two states of the same game.
 * @param prev - the state last drawn
 * @param next - the new state
 * @param level - level layout
 * @returns cues: transfers first
 */
export function diffCues(prev: GameState, next: GameState, level: LevelDef): Cue[] {
  const cues: Cue[] = [];
  for (let i = 0; i < next.chefs.length; i++) {
    const t = chefTransfer(prev, next, level, i);
    if (t) cues.push(t);
  }

  for (const def of level.stations) {
    const a = prev.stations[def.id];
    const b = next.stations[def.id];
    if (!a || !b) continue;
    const before = a.thing?.kind === THING.ingredient ? a.thing.item : null;
    const after = b.thing?.kind === THING.ingredient ? b.thing.item : null;
    if (after && !before && isHeatStation(def.kind)) cues.push({ type: 'heatStarted', station: def });
    if (before && after && before.id === after.id) {
      if (before.cook !== after.cook && after.cook === 'cooked') cues.push({ type: 'cooked', station: def });
      if (before.cook !== after.cook && after.cook === 'burnt') cues.push({ type: 'burnt', station: def });
      if (!before.chopped && after.chopped) cues.push({ type: 'chopped', station: def });
    }
    if (def.kind === STATION.board && after && b.progressTicks > a.progressTicks) {
      // The cutter is the empty-handed chef closest to the board.
      let chef = -1;
      let best = Infinity;
      for (const c of next.chefs) {
        const d = Math.hypot(c.pos.x - def.pos.x, c.pos.y - def.pos.y);
        if (!c.held && d < best) {
          best = d;
          chef = c.id;
        }
      }
      if (chef >= 0) cues.push({ type: 'chopping', station: def, chef });
    }
  }

  if (next.stats.served > prev.stats.served) {
    const serve = cues.find((c): c is TransferCue => c.type === 'transfer' && c.kind === 'serve');
    const hatch = serve?.station ?? level.stations.find((s) => s.kind === STATION.hatch);
    if (hatch) cues.push({ type: 'served', station: hatch, perfect: !!serve && itemsOf(serve.item).some((i) => i.perfect) });
  }

  prev.tickets.forEach((t, slot) => {
    if (next.tickets.some((n) => n.id === t.id)) return;
    // A ticket with no more patience than the time that passed walked out; otherwise it was served.
    const happy = t.remainingTicks > next.tick - prev.tick && next.stats.served > prev.stats.served;
    cues.push({ type: 'customerLeft', ticketId: t.id, slot, happy });
  });
  for (const t of next.tickets) {
    if (!prev.tickets.some((p) => p.id === t.id)) cues.push({ type: 'customerNew', ticketId: t.id });
  }
  return cues;
}
