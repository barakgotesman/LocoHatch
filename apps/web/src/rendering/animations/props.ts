/**
 * Small meshes used only by animations: the chopping knife, the fry basket insert and the coin,
 * star and crumb particles. Each is built once and shared.
 */
import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Shape, TorusGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { ModelBuilder, cyl, rbox } from '../models/build';

let knife: BufferGeometry | undefined;
let basket: BufferGeometry | undefined;

/**
 * A chef's knife lying along x, cutting edge at y=0.
 * @returns the shared geometry
 */
export function knifeGeometry(): BufferGeometry {
  if (!knife) {
    knife = new ModelBuilder()
      .add(rbox(0.28, 0.12, 0.025, 0.006), '#E9EEF2', { pos: [-0.05, 0.06, 0] })
      .add(rbox(0.15, 0.06, 0.05, 0.015), '#4A2F22', { pos: [0.165, 0.09, 0] })
      .add(cyl(0.013, 0.013, 0.056, 8), '#C9CFD6', { pos: [0.165, 0.09, 0], rot: [Math.PI / 2, 0, 0] })
      .build();
  }
  return knife;
}

/**
 * The wire insert that dips into the oil: a rim and a handle toward the chef side (+z).
 * @returns the shared geometry
 */
export function basketGeometry(): BufferGeometry {
  if (!basket) {
    basket = new ModelBuilder()
      .add(new TorusGeometry(0.22, 0.02, 6, 18), '#9AA2AC', { pos: [0, 0.04, 0], rot: [Math.PI / 2, 0, 0] })
      .add(rbox(0.05, 0.035, 0.24, 0.01), '#9AA2AC', { pos: [0, 0.08, 0.31], rot: [-0.25, 0, 0] })
      .add(rbox(0.09, 0.06, 0.13, 0.02), '#33313A', { pos: [0, 0.12, 0.46] })
      .build();
  }
  return basket;
}

/**
 * Unit geometries for the particle shapes, in SHAPE order (bit, coin, star).
 * @returns new geometries
 */
export function particleGeometries(): [BufferGeometry, BufferGeometry, BufferGeometry] {
  const coin = new CylinderGeometry(0.5, 0.5, 0.18, 14);
  coin.rotateX(Math.PI / 2);
  const star = new Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.6 : 0.26;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return [new BoxGeometry(0.8, 0.8, 0.8), coin, new ExtrudeGeometry(star, { depth: 0.18, bevelEnabled: false })];
}
