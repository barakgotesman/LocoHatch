import { describe, expect, it } from 'vitest';
import { CHEF_SKINS, POSTCARD_MAX_CHEFS, POSTCARD_SIZE, choosePoses } from '@loco/shared';
import type { ChefSkinId } from '@loco/shared';
import { chefGeometry } from '../../rendering/models/characters';
import { CHEF_SAFE, CHEF_SCALE_BY_COUNT, chefScreenBox, placeChefs, postcardCamera } from './postcardFraming';
import type { ChefExtent } from './postcardFraming';

const ASPECT = POSTCARD_SIZE.width / POSTCARD_SIZE.height;
/** Screen slack for the rounding of the half-width estimate. */
const EPS = 0.03;

/**
 * The real size of a skin's chef model at scale 1.
 * @param skin - skin id
 * @returns half the widest reach, and the height
 */
function extentOfSkin(skin: ChefSkinId): ChefExtent {
  const geo = chefGeometry('#D63B3B', skin, CHEF_SKINS[skin].defaultHat);
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  return { halfWidth: Math.max(Math.abs(b.min.x), Math.abs(b.max.x), Math.abs(b.min.z), Math.abs(b.max.z)), height: b.max.y };
}

const SKINS = Object.keys(CHEF_SKINS) as ChefSkinId[];

describe('placeChefs', () => {
  it('keeps every chef fully inside the safe box, for every party size, skin, seed and retake', () => {
    for (let n = 1; n <= POSTCARD_MAX_CHEFS; n++) {
      for (let seed = 1; seed <= 12; seed++) {
        for (let retake = 0; retake < 3; retake++) {
          const poses = choosePoses(seed * 7919, retake, n);
          // Worst case: every seat wears the widest-reaching skin, then each skin alone in seat order.
          for (const skin of SKINS) {
            const extents = poses.map((_, i) => extentOfSkin(SKINS[(SKINS.indexOf(skin) + i) % SKINS.length]!));
            const cx = 6;
            const cam = postcardCamera(cx, ASPECT);
            const spots = placeChefs(cx, ASPECT, poses, extents);
            expect(spots).toHaveLength(n);
            spots.forEach((s, i) => {
              const box = chefScreenBox(cam, s, extents[i]!, poses[i]!.hop);
              expect(box.left).toBeGreaterThanOrEqual(CHEF_SAFE.left - EPS);
              expect(box.right).toBeLessThanOrEqual(CHEF_SAFE.right + EPS);
              expect(box.top).toBeLessThanOrEqual(CHEF_SAFE.top + EPS);
              expect(box.bottom).toBeGreaterThanOrEqual(CHEF_SAFE.bottom);
            });
          }
        }
      }
    }
  });

  it('draws a lone chef large and a party smaller, never below the minimum', () => {
    const extents = [extentOfSkin('classic')];
    const solo = placeChefs(0, ASPECT, choosePoses(1, 0, 1), extents)[0]!;
    expect(solo.scale).toBeGreaterThan(1.2);
    const four = placeChefs(0, ASPECT, choosePoses(1, 0, 4), SKINS.slice(0, 4).map(extentOfSkin));
    for (const s of four) expect(s.scale).toBeGreaterThanOrEqual(0.6);
    expect(CHEF_SCALE_BY_COUNT[1]!).toBeGreaterThan(CHEF_SCALE_BY_COUNT[4]!);
  });

  it('keeps the seat order of the poses and never puts two chefs on the same spot', () => {
    const poses = choosePoses(5, 0, 4);
    const spots = placeChefs(0, ASPECT, poses, poses.map(() => extentOfSkin('classic')));
    const byPoseX = poses.map((p, i) => ({ px: p.x, x: spots[i]!.x })).sort((a, b) => a.px - b.px);
    for (let i = 1; i < byPoseX.length; i++) expect(byPoseX[i]!.x).toBeGreaterThan(byPoseX[i - 1]!.x);
  });
});
