/**
 * What each tutorial step looks like: the station before and after the chef acts, and what is in
 * the chef's hands. This only illustrates the lesson data from content/; it decides nothing
 * about the game.
 */
import type { IntroStep, StationKind } from '@loco/shared';

/** How cooked an illustrated ingredient looks. */
export type Look = 'raw' | 'cooked' | 'burnt';

/** One illustrated ingredient. */
export interface Bit {
  id: string;
  cook: Look;
  chopped: boolean;
}

/** A thing that can be carried or set down: a loose ingredient, or a plate with its contents. */
export type Load = { kind: 'food'; bit: Bit } | { kind: 'plate'; bits: Bit[] };

/** A picture to render: a station (with or without something on it), or a thing on its own. */
export type PictureSpec = { kind: 'station'; station: StationKind; on: Load | null } | { kind: 'load'; load: Load };

/** The two halves of one step. */
export interface Frame {
  station: StationKind;
  action: IntroStep['action'];
  before: { on: Load | null; hand: Load | null };
  after: { on: Load | null; hand: Load | null };
}

/**
 * A loose ingredient.
 * @param id - ingredient id
 * @param cook - how cooked it looks
 * @param chopped - cut on a board
 * @returns the load
 */
export function food(id: string, cook: Look = 'raw', chopped = false): Load {
  return { kind: 'food', bit: { id, cook, chopped } };
}

/**
 * A plate holding the given ingredients, each drawn ready to eat.
 * @param ids - ingredient ids in plating order
 * @returns the load
 */
export function plated(ids: readonly string[]): Load {
  return { kind: 'plate', bits: ids.map((id) => ({ id, cook: 'cooked' as const, chopped: true })) };
}

/** The finished dish the generic `dish` token stands for. */
const DISH = ['bun', 'patty'];

/**
 * Turn a token from the lesson data into something drawable.
 * @param token - ingredient id, `plate`, `dish`, `burnt` or `dirty`
 * @returns the load
 */
function load(token: string): Load {
  if (token === 'plate') return plated([]);
  if (token === 'dish') return plated(DISH);
  if (token === 'burnt') return food('patty', 'burnt');
  return food(token);
}

/**
 * The before and after of one step.
 * @param step - lesson step
 * @returns the frame
 */
export function frameFor(step: IntroStep): Frame {
  const { station, item, holding, action } = step;
  const base = { station, action };
  const heated = station === 'grill' || station === 'fryer' || station === 'toaster' || station === 'oven';

  if (item === 'dirty') {
    // Washing: a used plate (a crumb of burnt food on it) turns into a clean one while the bar fills.
    return { ...base, before: { on: { kind: 'plate', bits: [{ id: 'patty', cook: 'burnt', chopped: false }] }, hand: null }, after: { on: plated([]), hand: null } };
  }
  if (action === 'wait' && item) {
    return { ...base, before: { on: food(item), hand: null }, after: { on: food(item, 'cooked'), hand: null } };
  }
  if (action === 'chop' && item) {
    return { ...base, before: { on: food(item), hand: null }, after: { on: food(item, 'raw', true), hand: null } };
  }
  if (holding === 'plate' && item) {
    // Scooping: the plate in hand picks the finished food up off the station.
    const id = load(item);
    const ready = id.kind === 'food' ? { ...id.bit, cook: heated ? ('cooked' as const) : id.bit.cook, chopped: station === 'board' } : null;
    if (ready) {
      return { ...base, before: { on: { kind: 'food', bit: ready }, hand: plated([]) }, after: { on: null, hand: { kind: 'plate', bits: [ready] } } };
    }
  }
  if (item === 'plate' && holding) {
    // Adding an ingredient to a plate that is already down.
    return { ...base, before: { on: plated([]), hand: load(holding) }, after: { on: plated([holding]), hand: null } };
  }
  if (holding) {
    // Setting down. The trash swallows it.
    const carried = load(holding);
    return { ...base, before: { on: null, hand: carried }, after: { on: station === 'trash' ? null : carried, hand: null } };
  }
  // Empty hands: take. A crate or plate rack never runs out, so the station keeps its look.
  const dispenser = station === 'crate' || station === 'sauce';
  const endless = dispenser || station === 'plateRack';
  const thing = item ? load(item) : station === 'plateRack' ? plated([]) : null;
  const shown = dispenser && item ? food(item) : endless ? null : thing;
  return { ...base, before: { on: shown, hand: null }, after: { on: endless ? shown : null, hand: thing } };
}

/**
 * Stable cache key for a picture.
 * @param spec - the picture
 * @returns the key
 */
export function pictureKey(spec: PictureSpec): string {
  const one = (l: Load | null): string => {
    if (!l) return '-';
    const bits = l.kind === 'food' ? [l.bit] : l.bits;
    return `${l.kind}:${bits.map((b) => `${b.id}.${b.cook}${b.chopped ? '.chopped' : ''}`).join('+')}`;
  };
  return spec.kind === 'station' ? `station/${spec.station}/${one(spec.on)}` : `load/${one(spec.load)}`;
}
