import { describe, expect, it } from 'vitest';
import { LEVEL_LIST } from '../content/levels.js';
import { getRecipe } from '../content/recipes.js';
import { getIngredient, slicedFrom, stepsOf } from '../content/ingredients.js';
import { producerOf } from '../content/machines.js';
import { approachTiles, findPath } from './grid.js';
import { starsFor } from './results.js';
import { playLevel } from './testing/bot.js';
import { playLevelPipelined } from './testing/pipelineBot.js';

const SEEDS = [1, 2, 3, 4, 5];

describe.each(LEVEL_LIST.map((l) => [l.id, l] as const))('level %s', (_id, level) => {
  it('has every ordered ingredient in a crate (or made by a machine) and a station to prepare it', () => {
    const kinds = new Set(level.stations.map((s) => s.kind));
    /** An ingredient is available when something hands it out or a machine in the level makes it from available parts. */
    const available = (id: string): boolean => {
      // Slices are cut from a whole pizza on a board: available when the pizza is.
      const cut = slicedFrom(id);
      if (cut) {
        expect(kinds.has('board'), `board for ${id}`).toBe(true);
        return available(cut.source.id);
      }
      const prod = producerOf(id);
      const supplied = prod
        ? kinds.has(prod.machine.kind) && prod.recipe.inputs.every(available)
        : level.stations.some((s) => (s.kind === 'crate' || s.kind === 'sauce') && s.ingredient === id);
      for (const step of stepsOf(getIngredient(id))) {
        if (step.kind === 'cook') expect(kinds.has(step.station), `heat for ${id}`).toBe(true);
        else expect(kinds.has('board'), `board for ${id}`).toBe(true);
      }
      return supplied;
    };
    for (const recipeId of level.recipes) {
      for (const id of getRecipe(recipeId).items) expect(available(id), `supply for ${id}`).toBe(true);
    }
    for (const kind of ['plateRack', 'hatch', 'trash'] as const) expect(kinds.has(kind)).toBe(true);
  });

  it('lets the first chef reach every station', () => {
    const spawn = level.chefSpawns[0]!;
    for (const st of level.stations) {
      expect(findPath(level, spawn, approachTiles(level, st)), st.id).not.toBeNull();
    }
  });

  /*
   * The two scripted players bracket what a human can do (see engine/testing/):
   *  - the PIPELINED bot keeps several dishes in flight like a good player. Star scores are set so that
   *    it earns three stars with nobody walking out on every seed, so a level is beatable by a strong
   *    human and not trivial for it.
   *  - the ONE-DISH bot cooks a single dish at a time and never overlaps anything. It is the floor: a
   *    beginner who just follows each order from start to finish must still pass (one star at least).
   */
  it('star thresholds rise, and the pipelined bot earns three stars with nobody walking out', () => {
    const [one, two, three] = level.starScores;
    expect(one).toBeLessThan(two);
    expect(two).toBeLessThan(three);
    for (const seed of SEEDS) {
      const s = playLevelPipelined(level.id, seed);
      expect(starsFor(level, s.score), `seed ${seed} scored ${s.score}`).toBe(3);
      expect(s.stats.expired).toBe(0);
    }
  });

  it('is passable by a beginner: the one-dish floor bot always earns at least one star', () => {
    for (const seed of SEEDS) {
      const s = playLevel(level.id, seed);
      expect(starsFor(level, s.score), `seed ${seed} scored ${s.score}`).toBeGreaterThanOrEqual(1);
    }
  });

  it('still earns three stars with a second chef standing in the kitchen (the plate cap grows with the crew, never stalls)', () => {
    for (const seed of SEEDS) {
      const s = playLevelPipelined(level.id, seed, 2);
      expect(starsFor(level, s.score), `seed ${seed} scored ${s.score}`).toBe(3);
      expect(s.stats.expired).toBe(0);
    }
  });
});
