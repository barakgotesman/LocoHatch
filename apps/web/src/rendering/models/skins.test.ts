import { describe, expect, it } from 'vitest';
import { CHEF_SKINS, CHEF_SKIN_IDS, HAT_COLOR_IDS } from '@loco/shared';
import { SKIN_LIFE } from '../animations/life';
import { APP_PIVOT, chefRig, skinGeometry } from './skins';

describe('chef skins', () => {
  it('has a definition, life tuning, appendage pivot and a model for every skin id', () => {
    for (const id of CHEF_SKIN_IDS) {
      expect(CHEF_SKINS[id].id).toBe(id);
      expect(CHEF_SKINS[id].name.length).toBeGreaterThan(0);
      expect(HAT_COLOR_IDS).toContain(CHEF_SKINS[id].defaultHat);
      expect(SKIN_LIFE[id]).toBeDefined();
      expect(APP_PIVOT[id]).toBeDefined();
      const g = skinGeometry(id, CHEF_SKINS[id].defaultHat, '#E4553F');
      expect(g.attributes.position!.count).toBeGreaterThan(0);
    }
  });

  it('keeps every skin to four meshes (three on lite) and a bounded vertex count', () => {
    const counts: Record<string, number> = {};
    for (const id of CHEF_SKIN_IDS) {
      const full = chefRig(id, CHEF_SKINS[id].defaultHat, '#3B8ED0', false);
      const lite = chefRig(id, CHEF_SKINS[id].defaultHat, '#3B8ED0', true);
      expect(full.app).not.toBeNull();
      expect(lite.app).toBeNull();
      expect(full.eyes.attributes.position!.count).toBeGreaterThan(0);
      counts[id] = [full.body, full.head, full.eyes, full.app!].reduce((n, g) => n + g.attributes.position!.count, 0);
      expect(counts[id]).toBeLessThan(60000);
    }
    const mean = Object.values(counts).reduce((a, b) => a + b, 0) / Object.keys(counts).length;
    // The newest skin must not be heavier than twice the average one.
    expect(counts.shihtzu!).toBeLessThan(mean * 2);
  });
});
