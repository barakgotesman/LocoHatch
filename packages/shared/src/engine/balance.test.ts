import { describe, expect, it } from 'vitest';
import { LEVEL_LIST } from '../content/levels.js';
import { getRecipe } from '../content/recipes.js';
import { getIngredient } from '../content/ingredients.js';
import { approachTiles, findPath } from './grid.js';
import { starsFor } from './results.js';
import { playLevel } from './testing/bot.js';

const SEEDS = [1, 2, 3, 4, 5];

describe.each(LEVEL_LIST.map((l) => [l.id, l] as const))('level %s', (_id, level) => {
  it('has every ordered ingredient in a crate and a station to prepare it', () => {
    const kinds = new Set(level.stations.map((s) => s.kind));
    for (const recipeId of level.recipes) {
      for (const id of getRecipe(recipeId).items) {
        expect(level.stations.some((s) => s.kind === 'crate' && s.ingredient === id), `crate for ${id}`).toBe(true);
        const def = getIngredient(id);
        if (def.cook) expect(kinds.has(def.cook.station), `heat for ${id}`).toBe(true);
        if (def.chop) expect(kinds.has('board'), `board for ${id}`).toBe(true);
      }
    }
    for (const kind of ['plateRack', 'hatch', 'trash'] as const) expect(kinds.has(kind)).toBe(true);
  });

  it('lets the first chef reach every station', () => {
    const spawn = level.chefSpawns[0]!;
    for (const st of level.stations) {
      expect(findPath(level, spawn, approachTiles(level, st)), st.id).not.toBeNull();
    }
  });

  it('star thresholds rise, and a steady scripted run earns three stars', () => {
    const [one, two, three] = level.starScores;
    expect(one).toBeLessThan(two);
    expect(two).toBeLessThan(three);
    for (const seed of SEEDS) {
      const s = playLevel(level.id, seed);
      expect(starsFor(level, s.score), `seed ${seed} scored ${s.score}`).toBe(3);
      expect(s.stats.expired).toBe(0);
    }
  });
});
