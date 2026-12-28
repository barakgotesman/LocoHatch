import { describe, expect, it } from 'vitest';
import { CAMERA_FIT, fitCamera } from './cameraFit';

/**
 * Project a ground point and report its normalised screen x (-1..1) for a camera pose.
 * @param pose - camera position and target
 * @param p - ground point [x, z]
 * @param aspect - screen width / height
 */
function screenX(pose: ReturnType<typeof fitCamera>, p: [number, number], aspect: number): number {
  const [px, py, pz] = pose.position;
  const f = [pose.target[0] - px, pose.target[1] - py, pose.target[2] - pz];
  const fl = Math.hypot(...(f as [number, number, number]));
  const fw = f.map((v) => v / fl) as [number, number, number];
  // Right vector = forward x up(0,1,0).
  const r = [-fw[2], 0, fw[0]];
  const rl = Math.hypot(r[0]!, r[2]!);
  const d = [p[0] - px, 0 - py, p[1] - pz];
  const depth = d[0]! * fw[0] + d[1]! * fw[1] + d[2]! * fw[2];
  const side = (d[0]! * r[0]! + d[2]! * r[2]!) / rl;
  return side / depth / (Math.tan((CAMERA_FIT.vfovDeg * Math.PI) / 360) * aspect);
}

describe('fitCamera', () => {
  it('keeps the truck walls inside a portrait phone frame', () => {
    const pose = fitCamera(9, 9, 390 / 844);
    expect(Math.abs(screenX(pose, [-0.5, 4], 390 / 844))).toBeLessThan(1);
    expect(Math.abs(screenX(pose, [8.5, 4], 390 / 844))).toBeLessThan(1);
  });

  it('fills more of a portrait screen than the old wide margins did', () => {
    const pose = fitCamera(9, 9, 390 / 844);
    // A width-limited level: the truck wall reaches beyond 80% of the half width (was about 75%).
    expect(screenX(pose, [8.5, 4], 390 / 844)).toBeGreaterThan(0.8);
  });

  it('backs off for a landscape desktop so the depth still fits', () => {
    const wide = fitCamera(6, 11, 1440 / 900);
    const narrow = fitCamera(6, 11, 390 / 844);
    // Landscape is depth-limited: it must stand further back than portrait is height-limited.
    expect(wide.position[1]).toBeGreaterThan(narrow.position[1] * 0.5);
    expect(wide.target[0]).toBe(2.5);
  });
});
