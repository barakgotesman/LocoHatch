import type { StationKind } from './types.js';

/**
 * Something a level can introduce: a dish on the menu, an ingredient, a kind of station, or a
 * twist system that has no station of its own (only `movingTruck` so far).
 */
export type IntroElementKind = 'recipe' | 'ingredient' | 'station' | 'twist';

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
 * `plate` is an empty plate, `dish` a finished plate, `burnt` ruined food, `dirty` a used plate.
 */
export const INTRO_TOKENS = ['plate', 'dish', 'burnt', 'dirty'] as const;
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
  {
    // Same knife work as lettuce, one more thing to cut.
    id: 'onion',
    teaches: [{ kind: 'ingredient', id: 'onion' }],
    steps: [
      { station: 'crate', item: 'onion', action: 'tap' },
      { station: 'board', holding: 'onion', action: 'tap' },
      { station: 'board', item: 'onion', action: 'chop' },
      { station: 'board', item: 'onion', holding: 'plate', action: 'tap' },
    ],
  },
  {
    // A dispenser: no timer, tap it with a plate in hand and the sauce lands on the plate.
    id: 'sauce',
    teaches: [
      { kind: 'station', id: 'sauce' },
      { kind: 'ingredient', id: 'sauce' },
    ],
    steps: [
      { station: 'sauce', item: 'sauce', action: 'tap' },
      { station: 'counter', item: 'plate', holding: 'sauce', action: 'tap' },
    ],
  },
  {
    // The tap combines a cup and a cut lemon; the chef stays while it pours, then plates the drink.
    id: 'tap',
    teaches: [
      { kind: 'station', id: 'tap' },
      { kind: 'ingredient', id: 'lemonade' },
      { kind: 'ingredient', id: 'cup' },
      { kind: 'ingredient', id: 'lemon' },
    ],
    steps: [
      { station: 'crate', item: 'cup', action: 'tap' },
      { station: 'tap', holding: 'cup', action: 'tap' },
      { station: 'tap', item: 'lemonade', action: 'wait' },
      { station: 'tap', item: 'lemonade', holding: 'plate', action: 'tap' },
    ],
  },
  {
    // The toaster is a third heat timer: short, and it burns soon after.
    id: 'toaster',
    teaches: [
      { kind: 'station', id: 'toaster' },
      { kind: 'ingredient', id: 'toastedBun' },
    ],
    steps: [
      { station: 'crate', item: 'toastedBun', action: 'tap' },
      { station: 'toaster', holding: 'toastedBun', action: 'tap' },
      { station: 'toaster', item: 'toastedBun', action: 'wait' },
      { station: 'toaster', item: 'toastedBun', holding: 'plate', action: 'tap' },
    ],
  },
  {
    id: 'steak',
    teaches: [{ kind: 'ingredient', id: 'steak' }],
    steps: [
      { station: 'crate', item: 'steak', action: 'tap' },
      { station: 'grill', holding: 'steak', action: 'tap' },
      { station: 'grill', item: 'steak', action: 'wait' },
      { station: 'grill', item: 'steak', holding: 'plate', action: 'tap' },
    ],
  },
  {
    // The blender runs by itself once loaded, so the chef can leave it and come back.
    id: 'blender',
    teaches: [
      { kind: 'station', id: 'blender' },
      { kind: 'ingredient', id: 'strawberryShake' },
      { kind: 'ingredient', id: 'chocolateShake' },
      { kind: 'ingredient', id: 'iceCream' },
      { kind: 'ingredient', id: 'strawberry' },
      { kind: 'ingredient', id: 'chocolate' },
    ],
    steps: [
      { station: 'crate', item: 'iceCream', action: 'tap' },
      { station: 'blender', holding: 'iceCream', action: 'tap' },
      { station: 'blender', item: 'strawberryShake', action: 'wait' },
      { station: 'blender', item: 'strawberryShake', holding: 'plate', action: 'tap' },
    ],
  },
  {
    // Roll the dough, then build the pizza at the table; the chef stays until it is made.
    id: 'pizzaTable',
    teaches: [
      { kind: 'station', id: 'pizzaTable' },
      { kind: 'ingredient', id: 'dough' },
      { kind: 'ingredient', id: 'pepperoni' },
      { kind: 'ingredient', id: 'mushroom' },
      { kind: 'ingredient', id: 'ham' },
      { kind: 'ingredient', id: 'pineapple' },
      { kind: 'ingredient', id: 'basil' },
    ],
    steps: [
      { station: 'crate', item: 'dough', action: 'tap' },
      { station: 'board', item: 'dough', action: 'chop' },
      { station: 'pizzaTable', holding: 'dough', action: 'tap' },
      { station: 'pizzaTable', holding: 'pepperoni', action: 'tap' },
    ],
  },
  {
    // The oven is a slow, forgiving heat timer: start the pizza and go and do something else.
    id: 'oven',
    teaches: [
      { kind: 'station', id: 'oven' },
      { kind: 'ingredient', id: 'margheritaPizza' },
      { kind: 'ingredient', id: 'pepperoniPizza' },
      { kind: 'ingredient', id: 'veggiePizza' },
      { kind: 'ingredient', id: 'hawaiianPizza' },
    ],
    steps: [
      { station: 'pizzaTable', item: 'pepperoniPizza', action: 'tap' },
      { station: 'oven', holding: 'pepperoniPizza', action: 'tap' },
      { station: 'oven', item: 'pepperoniPizza', action: 'wait' },
      { station: 'oven', item: 'pepperoniPizza', holding: 'plate', action: 'tap' },
    ],
  },
  {
    // Slicing is optional: a baked pizza is a whole-pizza order as it is, or goes on a board for slices.
    id: 'slicing',
    teaches: [
      { kind: 'ingredient', id: 'margheritaSlices' },
      { kind: 'ingredient', id: 'pepperoniSlices' },
      { kind: 'ingredient', id: 'veggieSlices' },
      { kind: 'ingredient', id: 'hawaiianSlices' },
    ],
    steps: [
      { station: 'oven', item: 'pepperoniPizza', action: 'tap' },
      { station: 'board', holding: 'pepperoniPizza', action: 'tap' },
      { station: 'board', item: 'pepperoniSlices', action: 'chop' },
      { station: 'board', item: 'pepperoniSlices', holding: 'plate', action: 'tap' },
    ],
  },
  {
    // Served plates come back dirty: stand at the sink while the hourglass runs, then take the clean plate.
    id: 'sink',
    teaches: [{ kind: 'station', id: 'sink' }],
    steps: [
      { station: 'hatch', holding: 'dish', action: 'tap' },
      { station: 'sink', item: 'dirty', action: 'wait' },
      { station: 'plateRack', action: 'tap' },
    ],
  },
  {
    // Power: too many hot machines at once blow the fuse and everything stops; the fuse box resets it.
    id: 'power',
    teaches: [
      { kind: 'station', id: 'generator' },
      { kind: 'station', id: 'fuseBox' },
    ],
    steps: [
      { station: 'oven', holding: 'pepperoniPizza', action: 'tap' },
      { station: 'fryer', holding: 'fries', action: 'tap' },
      { station: 'fuseBox', action: 'tap' },
      { station: 'oven', item: 'pepperoniPizza', action: 'wait' },
    ],
  },
  {
    // A rail cart carries things between the two halves of the kitchen. It can only be used while it
    // stands at a stop; leave a plate on it, it rides across, a teammate (or you) takes it off.
    id: 'cart',
    teaches: [{ kind: 'station', id: 'cart' }],
    steps: [
      { station: 'cart', holding: 'plate', action: 'tap' },
      { station: 'cart', item: 'plate', action: 'wait' },
      { station: 'cart', item: 'plate', action: 'tap' },
      { station: 'hatch', holding: 'dish', action: 'tap' },
    ],
  },
  {
    // Burnt food left alone ignites; the extinguisher puts one fire out, then the burnt food is binned.
    id: 'extinguisher',
    teaches: [{ kind: 'station', id: 'extinguisher' }],
    steps: [
      { station: 'grill', item: 'burnt', action: 'wait' },
      { station: 'extinguisher', action: 'tap' },
      { station: 'grill', item: 'burnt', action: 'tap' },
      { station: 'trash', holding: 'burnt', action: 'tap' },
    ],
  },
  {
    // Waves: orders arrive in bursts with a calm gap between them, so use the calm to get things cooking.
    id: 'waves',
    teaches: [{ kind: 'twist', id: 'waves' }],
    steps: [
      { station: 'plateRack', action: 'tap' },
      { station: 'grill', item: 'patty', action: 'wait' },
      { station: 'hatch', holding: 'dish', action: 'tap' },
    ],
  },
  {
    // Combo tickets: one ticket, several dishes; each plate is served on its own and ticks its part off.
    id: 'combos',
    teaches: [{ kind: 'twist', id: 'combos' }],
    steps: [
      { station: 'hatch', holding: 'dish', action: 'tap' },
      { station: 'hatch', holding: 'dish', action: 'tap' },
    ],
  },
  {
    // Ordered dishes: the layers go on in the order the ticket stacks them, bottom first.
    id: 'ordered',
    teaches: [{ kind: 'twist', id: 'ordered' }],
    steps: [
      { station: 'crate', item: 'pita', action: 'tap' },
      { station: 'sauce', item: 'hummus', holding: 'plate', action: 'tap' },
      { station: 'fryer', item: 'falafel', action: 'wait' },
      { station: 'hatch', holding: 'dish', action: 'tap' },
    ],
  },
  {
    // The moving truck: a dish left on a counter slides when the truck turns, so look where it went.
    id: 'movingTruck',
    teaches: [{ kind: 'twist', id: 'movingTruck' }],
    steps: [
      { station: 'counter', holding: 'dish', action: 'tap' },
      { station: 'counter', item: 'dish', action: 'wait' },
      { station: 'counter', item: 'dish', action: 'tap' },
    ],
  },
  {
    // A pita warms on the toaster like a toasted bun: do not leave it, it burns soon after.
    id: 'pita',
    teaches: [{ kind: 'ingredient', id: 'pita' }],
    steps: [
      { station: 'crate', item: 'pita', action: 'tap' },
      { station: 'toaster', holding: 'pita', action: 'tap' },
      { station: 'toaster', item: 'pita', action: 'wait' },
      { station: 'toaster', item: 'pita', holding: 'plate', action: 'tap' },
    ],
  },
  {
    // Hummus is a dispenser like sauce: tap it with a plate in hand and it lands on the plate.
    id: 'hummus',
    teaches: [{ kind: 'ingredient', id: 'hummus' }],
    steps: [
      { station: 'sauce', item: 'hummus', action: 'tap' },
      { station: 'counter', item: 'plate', holding: 'hummus', action: 'tap' },
    ],
  },
  {
    // Falafel fry in the fryer, like fries, and plate straight from it.
    id: 'falafel',
    teaches: [{ kind: 'ingredient', id: 'falafel' }],
    steps: [
      { station: 'crate', item: 'falafel', action: 'tap' },
      { station: 'fryer', holding: 'falafel', action: 'tap' },
      { station: 'fryer', item: 'falafel', action: 'wait' },
      { station: 'fryer', item: 'falafel', holding: 'plate', action: 'tap' },
    ],
  },
  {
    // Eggplant fries like falafel, but slower.
    id: 'eggplant',
    teaches: [{ kind: 'ingredient', id: 'eggplant' }],
    steps: [
      { station: 'crate', item: 'eggplant', action: 'tap' },
      { station: 'fryer', holding: 'eggplant', action: 'tap' },
      { station: 'fryer', item: 'eggplant', action: 'wait' },
      { station: 'fryer', item: 'eggplant', holding: 'plate', action: 'tap' },
    ],
  },
  {
    // The egg cooks on the grill and burns soon after.
    id: 'egg',
    teaches: [{ kind: 'ingredient', id: 'egg' }],
    steps: [
      { station: 'crate', item: 'egg', action: 'tap' },
      { station: 'grill', holding: 'egg', action: 'tap' },
      { station: 'grill', item: 'egg', action: 'wait' },
      { station: 'grill', item: 'egg', holding: 'plate', action: 'tap' },
    ],
  },
  {
    // Tahini is the last layer of a sabich: a wrong layer is refused, so build it in order.
    id: 'tahini',
    teaches: [{ kind: 'ingredient', id: 'tahini' }],
    steps: [
      { station: 'sauce', item: 'tahini', action: 'tap' },
      { station: 'counter', item: 'plate', holding: 'tahini', action: 'tap' },
    ],
  },
  {
    // Fish fry in the fryer like fries but burn sooner: with two fryers going, watch both clocks.
    id: 'fish',
    teaches: [{ kind: 'ingredient', id: 'fish' }],
    steps: [
      { station: 'crate', item: 'fish', action: 'tap' },
      { station: 'fryer', holding: 'fish', action: 'tap' },
      { station: 'fryer', item: 'fish', action: 'wait' },
      { station: 'fryer', item: 'fish', holding: 'plate', action: 'tap' },
    ],
  },
];
