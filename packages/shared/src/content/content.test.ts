import { describe, expect, it } from 'vitest';
import { INGREDIENTS, stepsOf } from './ingredients.js';
import { LEVEL_LIST } from './levels.js';
import { MACHINES, isSubMultiset } from './machines.js';
import { RECIPES } from './recipes.js';

/** Data validation for the multi-step content: ingredients, machines, recipes and levels agree. */

describe('ingredients', () => {
  it('have at most one cook step, so an item has one unambiguous cook state', () => {
    for (const def of Object.values(INGREDIENTS)) {
      expect(stepsOf(def).filter((s) => s.kind === 'cook').length, def.id).toBeLessThanOrEqual(1);
    }
  });

  it('cook steps burn later than they finish', () => {
    for (const def of Object.values(INGREDIENTS)) {
      for (const s of stepsOf(def)) if (s.kind === 'cook') expect(s.burnSec, def.id).toBeGreaterThan(s.cookSec);
    }
  });
});

describe('machines', () => {
  const recipes = Object.values(MACHINES).flatMap((m) => m.recipes.map((r) => ({ machine: m.kind, ...r })));

  it('only use and make known ingredients', () => {
    for (const r of recipes) {
      expect(INGREDIENTS[r.output], `${r.machine} output ${r.output}`).toBeDefined();
      for (const i of r.inputs) expect(INGREDIENTS[i], `${r.machine} input ${i}`).toBeDefined();
      expect(r.workSec, r.output).toBeGreaterThan(0);
    }
  });

  it('make each ingredient in one place only', () => {
    const outputs = recipes.map((r) => r.output);
    expect(new Set(outputs).size).toBe(outputs.length);
  });

  it('never start one recipe by accident while loading a bigger one in the same machine', () => {
    for (const machine of Object.values(MACHINES)) {
      for (const a of machine.recipes) {
        for (const b of machine.recipes) {
          if (a === b) continue;
          const inside = a.inputs.length < b.inputs.length && isSubMultiset(a.inputs, b.inputs);
          expect(inside, `${machine.kind}: ${a.output} is a part of ${b.output}`).toBe(false);
        }
      }
    }
  });
});

describe('recipes and levels', () => {
  it('only list known ingredients and fit on a plate', () => {
    for (const r of Object.values(RECIPES)) {
      expect(r.items.length, r.id).toBeLessThanOrEqual(5);
      for (const id of r.items) expect(INGREDIENTS[id], `${r.id}: ${id}`).toBeDefined();
    }
  });

  it('only order known recipes, and station ids are unique', () => {
    for (const level of LEVEL_LIST) {
      for (const id of level.recipes) expect(RECIPES[id], `level ${level.id}: ${id}`).toBeDefined();
      const ids = level.stations.map((s) => s.id);
      expect(new Set(ids).size, `level ${level.id}`).toBe(ids.length);
    }
  });
});
