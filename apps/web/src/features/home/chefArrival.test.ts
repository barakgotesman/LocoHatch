import { describe, expect, it } from 'vitest';
import { CHEF_ARRIVAL_SEC, CHEF_KITCHEN, FACE_HATCH, chefPose } from './chefArrival';
import type { ChefPose } from './chefArrival';

/** @returns a fresh pose to write into */
function blank(): ChefPose {
  return { x: 0, y: 0, z: 0, yaw: 0, roll: 0 };
}

describe('chefPose', () => {
  it('sits in the driver seat, facing forward, while the truck is still driving', () => {
    const p = chefPose(-1, 0, blank());
    expect(p.z).toBeGreaterThan(0.5);
    expect(p.y).toBeLessThan(0.5);
    expect(p.yaw).toBe(0);
  });

  it('ends in the kitchen facing the hatch', () => {
    const p = chefPose(CHEF_ARRIVAL_SEC + 5, 3, blank());
    expect([p.x, p.y, p.z]).toEqual([...CHEF_KITCHEN]);
    expect(p.yaw).toBeCloseTo(FACE_HATCH);
    expect(p.roll).toBe(0);
  });

  it('walks from the cab to the kitchen without ever going back', () => {
    let lastZ = Infinity;
    for (let t = 0.5; t <= CHEF_ARRIVAL_SEC; t += 0.05) {
      const p = chefPose(t, 0, blank());
      expect(p.z).toBeLessThanOrEqual(lastZ + 1e-9);
      lastZ = p.z;
    }
  });

  it('moves smoothly: no jump between neighbouring frames', () => {
    let prev = chefPose(-1, 0, blank());
    for (let t = 0; t <= CHEF_ARRIVAL_SEC + 0.2; t += 1 / 60) {
      const p = chefPose(t, 0, blank());
      // Feet bob and sway are small; a position or yaw jump would be a bug.
      expect(Math.abs(p.x - prev.x)).toBeLessThan(0.05);
      expect(Math.abs(p.z - prev.z)).toBeLessThan(0.05);
      expect(Math.abs(p.yaw - prev.yaw)).toBeLessThan(0.2);
      prev = p;
    }
  });

  it('stays low enough in the cab for his head to clear the roof', () => {
    // The chef is about 0.85 tall at this scale and the cab roof is at 1.41.
    for (let t = 0; t <= 1.3; t += 0.05) {
      expect(chefPose(t, 0, blank()).y + 0.85).toBeLessThan(1.41);
    }
  });

  it('is deterministic', () => {
    expect(chefPose(1.1, 2.2, blank())).toEqual(chefPose(1.1, 2.2, blank()));
  });
});
