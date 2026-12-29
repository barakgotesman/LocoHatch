import * as THREE from 'three';
import { cyl, dome, rbox, ring, sphere } from '../../rendering/models/build';
import { ModelBuilder, MOTION } from '../../rendering/models/build';

/**
 * Little people, boards, boats, bikes and dogs for the living map, baked like the other props:
 * one merged geometry per kind, vertex colors, drawn with one shared material through
 * InstancedMesh. Parts painted pure white (TINT) take the instance's color, so one geometry
 * serves many outfits and hulls. Everything is built at the origin: people stand on y = 0 and
 * face +z; things on the water sit on the surface. Display only.
 */

/** Paint that means "use the instance's color". */
const TINT = '#FFFFFF';

const SKIN = '#E9B48A';
const SKIN_DARK = '#B97C55';
const HAIR = '#3B2A22';
const DARK = '#2B2A3A';
const WOOD = '#B07A45';
const BAG = '#7A3E1D';
const FUR = '#C99B63';

/** Body proportions of a street walker (world units; a truck is about 0.8 tall). */
export const WALKER = { legLength: 0.14, height: 0.4 } as const;

/**
 * Shirt-only walker: legs are a separate instanced mesh (see legGeometry) so they can swing.
 * @param accessory - what the walker carries
 * @returns geometry with the tinted torso (and umbrella canopy)
 */
export function walkerGeometry(accessory: 'none' | 'bag' | 'umbrella'): THREE.BufferGeometry {
  const b = new ModelBuilder(MOTION);
  const hip = WALKER.legLength;
  b.add(rbox(0.12, 0.17, 0.075, 0.03), TINT, { pos: [0, hip + 0.085, 0] });
  b.add(sphere(0.052, 8, 6), SKIN, { pos: [0, hip + 0.22, 0] });
  b.add(dome(0.056, 8), HAIR, { pos: [0, hip + 0.235, -0.006], scale: [1, 0.8, 1] });
  for (const side of [-1, 1]) b.add(rbox(0.035, 0.13, 0.04, 0.015), SKIN_DARK, { pos: [side * 0.08, hip + 0.09, 0] });
  if (accessory === 'bag') {
    b.add(rbox(0.06, 0.08, 0.035, 0.012), BAG, { pos: [0.1, hip + 0.02, 0.02] });
    b.add(cyl(0.006, 0.006, 0.18, 4), BAG, { pos: [0.075, hip + 0.1, 0.02], rot: [0, 0, 0.35] });
  }
  if (accessory === 'umbrella') {
    b.add(cyl(0.007, 0.007, 0.34, 4), WOOD, { pos: [0.1, hip + 0.17, 0] });
    b.add(dome(0.17, 10), TINT, { pos: [0.1, hip + 0.33, 0], scale: [1, 0.55, 1] });
  }
  return b.build();
}

/**
 * One leg, hanging from the hip (origin at the top) so a rotation about x swings it.
 * @returns geometry; tinted so each walker can have its own trousers
 */
export function legGeometry(): THREE.BufferGeometry {
  const b = new ModelBuilder(MOTION);
  b.add(cyl(0.026, 0.022, WALKER.legLength, 6), TINT, { pos: [0, -WALKER.legLength / 2, 0] });
  b.add(rbox(0.045, 0.025, 0.07, 0.01), DARK, { pos: [0, -WALKER.legLength + 0.006, 0.012] });
  return b.build();
}

/**
 * A dog on a walk: body, head, tail and four legs, tinted fur.
 * @returns geometry
 */
export function dogGeometry(): THREE.BufferGeometry {
  const b = new ModelBuilder(MOTION);
  b.add(rbox(0.07, 0.065, 0.17, 0.025), TINT, { pos: [0, 0.095, 0] });
  b.add(sphere(0.04, 8, 6), TINT, { pos: [0, 0.14, 0.11] });
  b.add(rbox(0.03, 0.025, 0.04, 0.01), DARK, { pos: [0, 0.13, 0.15] });
  b.add(cyl(0.008, 0.012, 0.07, 4), TINT, { pos: [0, 0.14, -0.11], rot: [0.8, 0, 0] });
  for (const x of [-0.025, 0.025]) for (const z of [-0.06, 0.06]) b.add(cyl(0.01, 0.01, 0.07, 4), FUR, { pos: [x, 0.035, z] });
  return b.build();
}

/**
 * A cyclist: two wheels, a frame and a rider leaning forward.
 * @returns geometry; the bike frame and rider's top are tinted
 */
export function cyclistGeometry(): THREE.BufferGeometry {
  const b = new ModelBuilder(MOTION);
  for (const z of [-0.14, 0.14]) b.add(ring(0.095, 0.012, 14), DARK, { pos: [0, 0.105, z], rot: [0, Math.PI / 2, 0] });
  b.add(cyl(0.01, 0.01, 0.3, 4), TINT, { pos: [0, 0.14, 0], rot: [Math.PI / 2, 0, 0] });
  b.add(cyl(0.01, 0.01, 0.12, 4), TINT, { pos: [0, 0.2, 0.1], rot: [0.5, 0, 0] });
  b.add(rbox(0.1, 0.17, 0.07, 0.03), TINT, { pos: [0, 0.3, -0.02], rot: [0.5, 0, 0] });
  b.add(sphere(0.05, 8, 6), SKIN, { pos: [0, 0.41, 0.07] });
  b.add(dome(0.054, 8), '#E34B3D', { pos: [0, 0.425, 0.065], scale: [1, 0.8, 1] });
  b.add(cyl(0.017, 0.017, 0.15, 4), DARK, { pos: [0.03, 0.17, -0.04], rot: [0.3, 0, 0] });
  b.add(cyl(0.017, 0.017, 0.15, 4), DARK, { pos: [-0.03, 0.17, 0.02], rot: [-0.3, 0, 0] });
  b.add(cyl(0.012, 0.012, 0.14, 4), SKIN_DARK, { pos: [0.04, 0.3, 0.1], rot: [1.2, 0, 0] });
  return b.build();
}

/**
 * A kick scooter with a rider standing on it.
 * @returns geometry; the deck and the rider's top are tinted
 */
export function scooterGeometry(): THREE.BufferGeometry {
  const b = new ModelBuilder(MOTION);
  b.add(rbox(0.07, 0.02, 0.28, 0.008), TINT, { pos: [0, 0.055, 0] });
  for (const z of [-0.13, 0.14]) b.add(cyl(0.032, 0.032, 0.02, 8), DARK, { pos: [0, 0.035, z], rot: [0, 0, Math.PI / 2] });
  b.add(cyl(0.008, 0.008, 0.3, 4), DARK, { pos: [0, 0.2, 0.15], rot: [-0.15, 0, 0] });
  b.add(rbox(0.12, 0.16, 0.07, 0.03), TINT, { pos: [0, 0.22, -0.04] });
  b.add(sphere(0.05, 8, 6), SKIN, { pos: [0, 0.37, -0.03] });
  b.add(dome(0.054, 8), HAIR, { pos: [0, 0.385, -0.036], scale: [1, 0.8, 1] });
  for (const side of [-1, 1]) b.add(cyl(0.02, 0.018, 0.14, 5), DARK, { pos: [side * 0.025, 0.13, -0.03] });
  return b.build();
}

/**
 * Head, cap and shoulders of someone swimming; the rest is under water. Origin on the surface.
 * @returns geometry; the cap and shoulders are tinted
 */
export function swimmerGeometry(): THREE.BufferGeometry {
  const b = new ModelBuilder(MOTION);
  b.add(sphere(0.052, 8, 6), SKIN, { pos: [0, 0.03, 0.05] });
  b.add(dome(0.056, 8), TINT, { pos: [0, 0.042, 0.046], scale: [1, 0.85, 1] });
  b.add(sphere(0.085, 8, 6), TINT, { pos: [0, -0.02, -0.04], scale: [1.15, 0.55, 1.3] });
  return b.build();
}

/**
 * One swimming arm (origin at the shoulder, reaching along +z) so a rotation about x raises it.
 * @returns geometry
 */
export function armGeometry(): THREE.BufferGeometry {
  const b = new ModelBuilder(MOTION);
  b.add(cyl(0.019, 0.016, 0.17, 5), SKIN, { pos: [0, 0, 0.085], rot: [Math.PI / 2, 0, 0] });
  b.add(sphere(0.022, 6, 4), SKIN, { pos: [0, 0, 0.175] });
  return b.build();
}

/**
 * Someone floating in a swim ring, arms on the ring.
 * @returns geometry; the ring is tinted
 */
export function floaterGeometry(): THREE.BufferGeometry {
  const b = new ModelBuilder(MOTION);
  const r = new THREE.TorusGeometry(0.115, 0.036, 6, 14);
  r.rotateX(Math.PI / 2);
  b.add(r, TINT, { pos: [0, 0.005, 0] });
  b.add(cyl(0.07, 0.06, 0.09, 8), SKIN, { pos: [0, 0.03, 0] });
  b.add(sphere(0.05, 8, 6), SKIN, { pos: [0, 0.13, 0.01] });
  b.add(dome(0.054, 8), HAIR, { pos: [0, 0.145, 0.004], scale: [1, 0.8, 1] });
  for (const side of [-1, 1]) b.add(cyl(0.017, 0.017, 0.12, 4), SKIN, { pos: [side * 0.1, 0.06, 0.03], rot: [0.6, 0, side * 0.5] });
  return b.build();
}

/**
 * A stand-up paddle board with a paddler.
 * @returns geometry (long axis z); the board is tinted
 */
export function boardGeometry(): THREE.BufferGeometry {
  const b = new ModelBuilder(MOTION);
  b.add(rbox(0.15, 0.03, 0.62, 0.015), TINT, { pos: [0, 0.012, 0] });
  for (const side of [-1, 1]) b.add(cyl(0.02, 0.017, 0.16, 5), DARK, { pos: [side * 0.035, 0.1, 0] });
  b.add(rbox(0.1, 0.15, 0.06, 0.025), '#F2B632', { pos: [0, 0.24, 0] });
  b.add(sphere(0.045, 8, 6), SKIN, { pos: [0, 0.35, 0] });
  b.add(cyl(0.008, 0.008, 0.45, 4), WOOD, { pos: [0.1, 0.22, 0.04], rot: [0.3, 0, 0.12] });
  b.add(rbox(0.05, 0.1, 0.012, 0.005), WOOD, { pos: [0.115, -0.01, 0.13], rot: [0.3, 0, 0.12] });
  return b.build();
}

/**
 * A sea kayak with a paddler holding a double-bladed paddle.
 * @returns geometry (long axis z); the hull is tinted
 */
export function kayakGeometry(): THREE.BufferGeometry {
  const b = new ModelBuilder(MOTION);
  const hull = cyl(0.07, 0.05, 0.62, 8);
  hull.rotateX(Math.PI / 2);
  b.add(hull, TINT, { pos: [0, 0.03, 0], scale: [1, 0.6, 1] });
  b.add(rbox(0.1, 0.13, 0.06, 0.025), '#E34B3D', { pos: [0, 0.14, -0.02] });
  b.add(sphere(0.045, 8, 6), SKIN, { pos: [0, 0.25, -0.02] });
  b.add(dome(0.05, 8), '#FFFFFF', { pos: [0, 0.265, -0.026], scale: [1, 0.7, 1] });
  b.add(cyl(0.008, 0.008, 0.5, 4), WOOD, { pos: [0, 0.14, 0.02], rot: [0, 0, Math.PI / 2 - 0.25] });
  for (const side of [-1, 1]) b.add(rbox(0.07, 0.012, 0.045, 0.005), TINT, { pos: [side * 0.245, 0.14 + side * -0.06, 0.02] });
  return b.build();
}

/**
 * A small rowing boat with two people aboard.
 * @returns geometry (long axis z); the hull is tinted
 */
export function rowboatGeometry(): THREE.BufferGeometry {
  const b = new ModelBuilder(MOTION);
  b.add(rbox(0.22, 0.08, 0.5, 0.04), TINT, { pos: [0, 0.03, 0] });
  b.add(rbox(0.19, 0.02, 0.44, 0.008), WOOD, { pos: [0, 0.075, 0] });
  b.add(rbox(0.2, 0.03, 0.05, 0.01), WOOD, { pos: [0, 0.1, 0.04] });
  for (const z of [-0.1, 0.1]) {
    b.add(rbox(0.09, 0.12, 0.06, 0.025), z < 0 ? '#2C6FB7' : '#E34B3D', { pos: [0, 0.16, z] });
    b.add(sphere(0.042, 8, 6), z < 0 ? SKIN : SKIN_DARK, { pos: [0, 0.26, z] });
  }
  for (const side of [-1, 1]) b.add(cyl(0.007, 0.007, 0.38, 4), WOOD, { pos: [side * 0.18, 0.14, -0.1], rot: [0, 0, side * 1.0] });
  return b.build();
}

/**
 * A flat ring for ripples and splashes, lying on the water.
 * @returns geometry (not baked: plain, drawn with a basic material)
 */
export function rippleGeometry(): THREE.BufferGeometry {
  return new THREE.RingGeometry(0.86, 1, 18).rotateX(-Math.PI / 2);
}

/** Matte toy-like material for all the little people; parts painted TINT take the instance color. */
export const lifeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
lifeMat.onBeforeCompile = (shader) => {
  // Three multiplies every vertex by the instance color; only white-painted parts should take it,
  // so skin, hair and wheels keep their own colors on every instance.
  shader.vertexShader = shader.vertexShader.replace(
    '#include <color_vertex>',
    `#if defined( USE_COLOR )
      vColor = vec4( color.rgb, 1.0 );
      #ifdef USE_INSTANCING_COLOR
        float tintK = step( 0.99, min( color.r, min( color.g, color.b ) ) );
        vColor.rgb = mix( color.rgb, color.rgb * instanceColor.rgb, tintK );
      #endif
    #endif`,
  );
};
lifeMat.customProgramCacheKey = () => 'map-life';
