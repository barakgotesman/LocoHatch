// Re-exported here so content/index.ts needs a single line for the whole intro feature.
export * from './introLessons.js';
import { INTRO_LESSONS } from './introLessons.js';
import type { IntroElement, IntroStep } from './introLessons.js';
import { LEVEL_ORDER, getLevel } from './levels.js';
import { getRecipe } from './recipes.js';

/** A card in a level's intro modal. */
export type IntroCard =
  /** The new dishes, shown as ticket-style icon strips built from the recipe data. */
  | { type: 'menu'; recipes: string[] }
  /** A lesson's steps, plus which of the level's new elements it explains. */
  | { type: 'lesson'; lessonId: string; elements: IntroElement[]; steps: IntroStep[] };

/**
 * Stable string key for an element, used for set lookups.
 * @param e - the element
 * @returns e.g. "station:board"
 */
export function introKey(e: IntroElement): string {
  return `${e.kind}:${e.id}`;
}

/**
 * Everything a level puts in front of the player: its recipes, the ingredients those recipes
 * need, and its station kinds, each list in first-seen order.
 * @param levelId - level id
 * @returns elements, recipes first, then ingredients, then stations
 */
function elementsOf(levelId: string): IntroElement[] {
  const level = getLevel(levelId);
  const out: IntroElement[] = [];
  const seen = new Set<string>();
  const add = (e: IntroElement) => {
    const key = introKey(e);
    if (seen.has(key)) return;
    seen.add(key);
    out.push(e);
  };
  for (const r of level.recipes) add({ kind: 'recipe', id: r });
  for (const r of level.recipes) for (const i of getRecipe(r).items) add({ kind: 'ingredient', id: i });
  for (const s of level.stations) add({ kind: 'station', id: s.kind });
  // Twists that have no station to point at get their own element (only the moving truck so far).
  if (level.truck) add({ kind: 'twist', id: 'movingTruck' });
  // Mechanics with no station or ingredient of their own: bursts of orders, multi-dish tickets and layered dishes.
  if (level.waves) add({ kind: 'twist', id: 'waves' });
  if (level.combos) add({ kind: 'twist', id: 'combos' });
  if (level.recipes.some((r) => getRecipe(r).ordered)) add({ kind: 'twist', id: 'ordered' });
  return out;
}

/**
 * What a level introduces: every recipe, ingredient and station kind it uses that no earlier
 * level in LEVEL_ORDER used. Derived from data so a new level never needs its intro hand-listed.
 * A level outside LEVEL_ORDER is compared against the whole campaign.
 * @param levelId - level id
 * @returns new elements, recipes first, then ingredients, then stations
 */
export function newInLevel(levelId: string): IntroElement[] {
  const index = LEVEL_ORDER.indexOf(levelId);
  const earlier = index >= 0 ? LEVEL_ORDER.slice(0, index) : LEVEL_ORDER.filter((id) => id !== levelId);
  const known = new Set<string>();
  for (const id of earlier) for (const e of elementsOf(id)) known.add(introKey(e));
  return elementsOf(levelId).filter((e) => !known.has(introKey(e)));
}

/**
 * The cards a level's intro shows: one menu card for the new dishes, then each lesson that
 * explains at least one new element, in lesson order. Each new element is claimed by the first
 * lesson that teaches it, so a station and the ingredient it prepares share one card.
 * @param levelId - level id
 * @returns cards in display order; empty when the level brings nothing new
 */
export function introCards(levelId: string): IntroCard[] {
  const fresh = newInLevel(levelId);
  const cards: IntroCard[] = [];
  const recipes = fresh.filter((e) => e.kind === 'recipe').map((e) => e.id);
  if (recipes.length > 0) cards.push({ type: 'menu', recipes });

  const open = new Set(fresh.filter((e) => e.kind !== 'recipe').map(introKey));
  for (const lesson of INTRO_LESSONS) {
    const elements = lesson.teaches.filter((e) => open.has(introKey(e)));
    if (elements.length === 0) continue;
    for (const e of elements) open.delete(introKey(e));
    cards.push({ type: 'lesson', lessonId: lesson.id, elements, steps: lesson.steps });
  }
  return cards;
}

/**
 * New elements of a level that no lesson explains. Should always be empty; the tests use it so
 * a level adding a station or ingredient without a lesson fails loudly.
 * @param levelId - level id
 * @returns the unexplained elements
 */
export function missingIntros(levelId: string): IntroElement[] {
  const taught = new Set(INTRO_LESSONS.flatMap((l) => l.teaches.map(introKey)));
  return newInLevel(levelId).filter((e) => e.kind !== 'recipe' && !taught.has(introKey(e)));
}
