import type { StationKind } from './types.js';

/** Something a level can introduce: a dish on the menu, an ingredient, or a kind of station. */
export type IntroElementKind = 'recipe' | 'ingredient' | 'station';

export interface IntroElement {
  kind: IntroElementKind;
  /** Recipe id, ingredient id, or station kind. */
  id: string;
}

/**
 * What one tutorial step shows the player doing.
 * - `tap`: the ghost hand taps the station.
 * - `chop`: the chef stays at the board while a bar fills (the player taps once; no finger hold,
 *   because chopping keeps going on its own until done, see decision 0002).
 * - `wait`: the station works unattended while a bar fills (grill, fryer).
 */
export type IntroAction = 'tap' | 'chop' | 'wait';

/**
 * A thing drawn on a station or in the chef's hands: an ingredient id, or one of these tokens.
 * `plate` is an empty plate, `dish` a finished plate, `burnt` ruined food.
 */
export const INTRO_TOKENS = ['plate', 'dish', 'burnt'] as const;
export type IntroToken = (typeof INTRO_TOKENS)[number];

export interface IntroStep {
  /** The station the step happens at. */
  station: StationKind;
  /** Crates: the ingredient they hand out. Other stations: what sits on them. */
  item?: string;
  /** What the chef carries into this step, drawn as a small badge. */
  holding?: string;
  action: IntroAction;
}

/**
 * One tutorial card: a short illustrated sequence that teaches one or more elements. Cards are
 * picked for a level by which of their `teaches` elements are new there, so a lesson written
 * once is shown wherever its element first appears, never tied to a level number.
 */
export interface IntroLesson {
  id: string;
  /** Elements this lesson explains. The first lesson listing a new element claims it. */
  teaches: IntroElement[];
  /** At most four steps, so a card fits a 390 px wide phone in one row. */
  steps: IntroStep[];
}

/** Longest step sequence a card can show in one row on a narrow phone. */
export const INTRO_MAX_STEPS = 4;

/**
 * Every lesson, in the order cards are shown inside a level. Recipes need no lesson: their card
 * is built from the recipe's own items (an icon strip), so a new dish can never lack one.
 */
export const INTRO_LESSONS: readonly IntroLesson[] = [
  {
    // Build on a plate: plate down on a counter, then drop ingredients onto it.
    id: 'assemble',
    teaches: [
      { kind: 'station', id: 'plateRack' },
      { kind: 'station', id: 'counter' },
      { kind: 'station', id: 'crate' },
      { kind: 'ingredient', id: 'bun' },
    ],
    steps: [
      { station: 'plateRack', action: 'tap' },
      { station: 'counter', holding: 'plate', action: 'tap' },
      { station: 'crate', item: 'bun', action: 'tap' },
      { station: 'counter', item: 'plate', holding: 'bun', action: 'tap' },
    ],
  },
  {
    // The grill cooks unattended; tapping it with a plate in hand plates the patty.
    id: 'grill',
    teaches: [
      { kind: 'station', id: 'grill' },
      { kind: 'ingredient', id: 'patty' },
    ],
    steps: [
      { station: 'crate', item: 'patty', action: 'tap' },
      { station: 'grill', holding: 'patty', action: 'tap' },
      { station: 'grill', item: 'patty', action: 'wait' },
      { station: 'grill', item: 'patty', holding: 'plate', action: 'tap' },
    ],
  },
  {
    id: 'serve',
    teaches: [{ kind: 'station', id: 'hatch' }],
    steps: [
      { station: 'counter', item: 'dish', action: 'tap' },
      { station: 'hatch', holding: 'dish', action: 'tap' },
    ],
  },
  {
    // Burnt food goes in the trash; there is no fire before it is switched on by level data.
    id: 'trash',
    teaches: [{ kind: 'station', id: 'trash' }],
    steps: [
      { station: 'grill', item: 'burnt', action: 'tap' },
      { station: 'trash', holding: 'burnt', action: 'tap' },
    ],
  },
  {
    // Chopping pins the chef to the board until done; chopped food plates straight from it.
    id: 'board',
    teaches: [
      { kind: 'station', id: 'board' },
      { kind: 'ingredient', id: 'lettuce' },
      { kind: 'ingredient', id: 'tomato' },
    ],
    steps: [
      { station: 'crate', item: 'lettuce', action: 'tap' },
      { station: 'board', holding: 'lettuce', action: 'tap' },
      { station: 'board', item: 'lettuce', action: 'chop' },
      { station: 'board', item: 'lettuce', holding: 'plate', action: 'tap' },
    ],
  },
  {
    // Cheese needs no prep: straight from the crate onto the plate.
    id: 'cheese',
    teaches: [{ kind: 'ingredient', id: 'cheese' }],
    steps: [
      { station: 'crate', item: 'cheese', action: 'tap' },
      { station: 'counter', item: 'plate', holding: 'cheese', action: 'tap' },
    ],
  },
  {
    id: 'fryer',
    teaches: [
      { kind: 'station', id: 'fryer' },
      { kind: 'ingredient', id: 'fries' },
    ],
    steps: [
      { station: 'crate', item: 'fries', action: 'tap' },
      { station: 'fryer', holding: 'fries', action: 'tap' },
      { station: 'fryer', item: 'fries', action: 'wait' },
      { station: 'fryer', item: 'fries', holding: 'plate', action: 'tap' },
    ],
  },
];
