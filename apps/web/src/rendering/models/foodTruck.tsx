import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import * as THREE from 'three';
import { buildSoftGlowTexture } from '../glow';
import { lampMat } from '../materials';
import { ModelBuilder, cyl, flag, rbox, sphere } from './build';

/**
 * The food truck, one model for the title screen and the map. Front is +z, the serving hatches
 * face +x and -x, wheels touch y = 0, about 3.1 long, 1.7 wide and 2.2 tall (plus its roof sign).
 * Four merged geometries, one draw call each: the painted body, chrome, glass, and glowing lamps.
 * The box is a real hollow shell (hatch and cab windows are openings) so whatever stands inside,
 * like the chef on the title screen, shows through the glass. `lite` skips the tiny details for
 * the map's draw and triangle budget.
 */

const CORAL = '#F26B3A';
const CREAM = '#F6F1E6';
const NAVY = '#1D2B4F';
const NAVY_DEEP = '#141E3A';
const GOLD = '#F4B23E';
const TURQUOISE = '#2BB7C4';
const WARM_LIGHT = '#FDE08A';
const CHROME = '#E4EAF0';
const SEAM = '#7A2E1A';
/** Bunting colours along the roof edge, cycled. */
const BUNTING = [CORAL, TURQUOISE, GOLD, CREAM];
/** Tread blocks around each tyre (full detail only). */
const TREAD_BLOCKS = 10;

/** Glow and light tunables, in truck units (the model is ~3 long). */
const GLOW = {
  // Soft and warm, like real lamps seen through a little haze: small, low-strength glows over a smooth falloff.
  headlight: { color: '#FFE6B0', scale: 0.62, opacity: 0.42 },
  tail: { color: '#F2493A', scale: 0.4, opacity: 0.34 },
  interior: { color: '#FFD08A', scale: 1.7, opacity: 0.16 },
  beacon: { color: '#F5A940', scale: 0.42, lowOpacity: 0.1, highOpacity: 0.5, blinkHz: 0.9 },
  /** Ground light pool in front of the truck while it drives. */
  pool: { color: '#FFE0A0', opacity: 0.26, length: 4.2, width: 2.2, ahead: 3.4, easeRate: 6 },
  /** Exhaust trail: how many puffs, how long one lives, how high it climbs and how big it gets. Each stays where it was left, so a moving truck leaves a trail. */
  puff: { count: 10, life: 1.3, rise: 0.45, grow: 0.34, start: 0.1, color: '#DAD5CC', opacity: 0.3 },
} as const;
/**
 * The four wheels, each turning on its own axis: centre positions (x, y, z) in truck units, the
 * radius a tyre rolls on (tread tops included) and the spin in radians per second used when a
 * truck is driving without a known distance (the map).
 */
const WHEEL_SIDES = [-1, 1] as const;
const WHEEL_ZS = [-0.9, 1.05] as const;
const WHEEL_Y = 0.36;
const WHEEL_X = 0.8;
const WHEEL_ROLL_RADIUS = 0.4;
const WHEEL_DEFAULT_SPIN = 9;
/** Reused every frame when the wheels turn, so no allocation happens per frame. */
const WHEEL_EULER = new THREE.Euler();
const WHEEL_QUAT = new THREE.Quaternion();
const WHEEL_POS = new THREE.Vector3();
const WHEEL_ONE = new THREE.Vector3(1, 1, 1);
const WHEEL_MATRIX = new THREE.Matrix4();
/** Where the exhaust stack stands on the roof. */
const EXHAUST_POS: [number, number, number] = [0.55, 2.2, -1.3];

/**
 * Build the painted body (everything opaque and matte).
 * @param lite - skip tiny details (treads, spokes, interior props, bunting, valance, seams)
 * @param withWheels - include the tyres, hubs and treads (the default); the live truck leaves them out and draws turning wheels instead
 * @returns merged geometry with vertex colours
 */
export function buildFoodTruckBody(lite: boolean, withWheels = true): THREE.BufferGeometry {
  const b = new ModelBuilder();
  // Chassis and the box shell: floor, ceiling, back and front walls, side walls with a hatch
  // opening (z -1.15..0.15, y 1.0..1.6), livery stripes and the cream roof.
  b.add(rbox(1.66, 0.2, 3.1, 0.06), NAVY, { pos: [0, 0.52, 0] });
  // The floor and ceiling are a little narrower and shorter than the walls: boxes whose outer faces sit in the
  // same plane as a wall's (a cream floor edge against a coral wall) z-fight, and the faces flash as the camera moves.
  b.add(rbox(1.6, 0.08, 2.06, 0.02), CREAM, { pos: [0, 0.66, -0.55] });
  b.add(rbox(1.6, 0.08, 2.06, 0.02), CORAL, { pos: [0, 1.79, -0.55] });
  b.add(rbox(1.64, 1.2, 0.08, 0.03), CORAL, { pos: [0, 1.22, -1.57] });
  b.add(rbox(1.64, 1.2, 0.08, 0.03), CORAL, { pos: [0, 1.22, 0.46] });
  b.add(rbox(1.5, 1.0, 0.02, 0.01), WARM_LIGHT, { pos: [0, 1.2, -1.5] });
  for (const side of [-1, 1]) {
    b.add(rbox(0.07, 0.4, 2.1, 0.02), CORAL, { pos: [side * 0.785, 0.82, -0.55] });
    b.add(rbox(0.07, 0.22, 2.1, 0.02), CORAL, { pos: [side * 0.785, 1.71, -0.55] });
    b.add(rbox(0.07, 1.2, 0.45, 0.02), CORAL, { pos: [side * 0.785, 1.22, -1.375] });
    b.add(rbox(0.07, 1.2, 0.31, 0.02), CORAL, { pos: [side * 0.785, 1.22, 0.305] });
  }
  b.add(rbox(1.68, 0.16, 2.14, 0.04), GOLD, { pos: [0, 0.78, -0.55] });
  b.add(rbox(1.685, 0.035, 2.145, 0.01), TURQUOISE, { pos: [0, 0.92, -0.55] });
  b.add(rbox(1.72, 0.1, 2.2, 0.04), CREAM, { pos: [0, 1.86, -0.55] });
  b.add(rbox(1.74, 0.03, 2.22, 0.01), GOLD, { pos: [0, 1.805, -0.55] });

  // The cab is a shell too: floor, roof, side walls with a window opening (z 0.65..1.35, y 0.9..1.34),
  // and a front wall with the windshield opening (x -0.65..0.65).
  // Same for the cab: inset so no face shares a plane with a wall's.
  b.add(rbox(1.52, 0.08, 0.96, 0.02), CREAM, { pos: [0, 0.66, 1.0] });
  b.add(rbox(1.6, 0.08, 0.96, 0.03), CREAM, { pos: [0, 1.45, 1.0] });
  for (const side of [-1, 1]) {
    b.add(rbox(0.07, 0.37, 1.0, 0.02), CORAL, { pos: [side * 0.745, 0.715, 1.0] });
    b.add(rbox(0.07, 0.1, 1.0, 0.02), CORAL, { pos: [side * 0.745, 1.385, 1.0] });
    b.add(rbox(0.07, 0.9, 0.15, 0.02), CORAL, { pos: [side * 0.745, 0.98, 0.575] });
    b.add(rbox(0.07, 0.9, 0.15, 0.02), CORAL, { pos: [side * 0.745, 0.98, 1.425] });
    b.add(rbox(0.13, 0.9, 0.07, 0.02), CORAL, { pos: [side * 0.715, 0.98, 1.465] });
    // Window frames: bars above and below each opening.
    b.add(rbox(0.09, 0.04, 0.76, 0.01), NAVY, { pos: [side * 0.77, 1.365, 1.0] });
    b.add(rbox(0.09, 0.04, 0.76, 0.01), NAVY, { pos: [side * 0.77, 0.895, 1.0] });
  }
  b.add(rbox(1.56, 0.37, 0.07, 0.02), CORAL, { pos: [0, 0.715, 1.465] });
  b.add(rbox(1.56, 0.1, 0.07, 0.02), CORAL, { pos: [0, 1.385, 1.465] });
  b.add(rbox(1.4, 0.04, 0.05, 0.01), NAVY, { pos: [0, 1.365, 1.5] });
  b.add(rbox(1.4, 0.04, 0.05, 0.01), NAVY, { pos: [0, 0.895, 1.5] });
  b.add(rbox(1.64, 0.2, 0.18, 0.06), CREAM, { pos: [0, 0.5, 1.56] });
  // Cab interior: bench seat, dashboard and steering wheel.
  b.add(rbox(0.5, 0.1, 0.4, 0.03), NAVY, { pos: [-0.3, 0.76, 0.85] });
  b.add(rbox(0.5, 0.42, 0.08, 0.03), NAVY, { pos: [-0.3, 1.0, 0.65] });
  b.add(rbox(1.3, 0.14, 0.2, 0.04), NAVY, { pos: [0, 0.96, 1.36] });
  b.add(new THREE.TorusGeometry(0.1, 0.018, 6, 12), CREAM, { pos: [-0.3, 1.05, 1.24], rot: [1.1, 0, 0] });

  // Grille, plate, bumper bases and the roof sign.
  b.add(rbox(0.9, 0.2, 0.05, 0.02), NAVY, { pos: [0, 0.74, 1.54] });
  b.add(rbox(0.34, 0.1, 0.02, 0.01), CREAM, { pos: [0, 0.47, 1.71] });
  b.add(rbox(0.5, 0.16, 0.5, 0.05), '#C9C4B8', { pos: [-0.3, 1.99, -1.0] });
  b.add(rbox(1.1, 0.36, 0.08, 0.03), NAVY, { pos: [0, 2.14, 0.3] });
  b.add(rbox(0.9, 0.2, 0.09, 0.02), CORAL, { pos: [0, 2.14, 0.3] });
  b.add(sphere(0.12, 10, 6), GOLD, { pos: [0, 2.33, 0.3], scale: [1.4, 0.7, 0.5] });
  b.add(rbox(0.34, 0.04, 0.08, 0.015), CREAM, { pos: [0, 2.28, 0.3] });
  for (const x of [-0.45, 0.45]) b.add(rbox(0.05, 0.16, 0.06, 0.01), NAVY, { pos: [x, 1.98, 0.3] });
  // Rear badge: a round gold-and-cream logo plate.
  b.add(cyl(0.3, 0.3, 0.03, 18), GOLD, { pos: [0, 1.2, -1.625], rot: [Math.PI / 2, 0, 0] });
  b.add(cyl(0.23, 0.23, 0.035, 18), CREAM, { pos: [0, 1.2, -1.63], rot: [Math.PI / 2, 0, 0] });
  b.add(sphere(0.13, 10, 6), CORAL, { pos: [0, 1.2, -1.64], scale: [1.3, 0.8, 0.35] });
  b.add(cyl(0.05, 0.05, 0.12, 8), NAVY_DEEP, { pos: [0.55, 2.02, -1.3] });
  b.add(cyl(0.05, 0.05, 0.32, 8), NAVY_DEEP, { pos: [EXHAUST_POS[0], EXHAUST_POS[1] - 0.2, EXHAUST_POS[2]] });

  for (const side of [-1, 1]) {
    // Hatch trim, counter ledge, side menu panel and a round badge on the post beside it.
    b.add(rbox(0.09, 0.05, 1.34, 0.015), NAVY, { pos: [side * 0.8, 0.99, -0.5] });
    b.add(rbox(0.09, 0.05, 1.34, 0.015), NAVY, { pos: [side * 0.8, 1.61, -0.5] });
    b.add(rbox(0.09, 0.6, 0.05, 0.015), NAVY, { pos: [side * 0.8, 1.3, -1.16] });
    b.add(rbox(0.09, 0.6, 0.05, 0.015), NAVY, { pos: [side * 0.8, 1.3, 0.16] });
    b.add(rbox(0.34, 0.07, 1.34, 0.02), CREAM, { pos: [side * 0.98, 0.95, -0.5] });
    b.add(rbox(0.05, 0.62, 0.34, 0.02), NAVY, { pos: [side * 0.84, 1.34, 0.28] });
    for (let i = 0; i < 4; i++) b.add(rbox(0.06, 0.04, 0.22 - (i % 2) * 0.06, 0.01), i % 2 ? GOLD : CREAM, { pos: [side * 0.865, 1.5 - i * 0.12, 0.28] });
    b.add(cyl(0.17, 0.17, 0.03, 14), GOLD, { pos: [side * 0.83, 1.3, -1.375], rot: [0, 0, Math.PI / 2] });
    b.add(cyl(0.12, 0.12, 0.035, 14), CREAM, { pos: [side * 0.835, 1.3, -1.375], rot: [0, 0, Math.PI / 2] });
    // Mirror, door handle, awning (striped slabs sloping down and out).
    b.add(rbox(0.1, 0.18, 0.04, 0.015), NAVY, { pos: [side * 0.98, 1.2, 1.3] });
    b.add(rbox(0.05, 0.04, 0.16, 0.015), CREAM, { pos: [side * 0.8, 1.0, 1.2] });
    for (let i = 0; i < 6; i++) {
      const z = -1.1 + i * 0.2;
      b.add(rbox(0.36, 0.05, 0.2, 0.015), i % 2 === 0 ? TURQUOISE : CREAM, { pos: [side * 1.0, 1.74, z], rot: [0, 0, -side * 0.3] });
    }
    // Props on the counter ledge: a plant pot and a pair of cups.
    b.add(cyl(0.07, 0.05, 0.1, 8), '#B4783C', { pos: [side * 0.98, 1.035, -0.95] });
    b.add(sphere(0.09, 8, 6), '#4A9A3A', { pos: [side * 0.98, 1.13, -0.95] });
    b.add(cyl(0.04, 0.03, 0.08, 8), CREAM, { pos: [side * 0.98, 1.0, -0.3] });
    b.add(cyl(0.04, 0.03, 0.08, 8), CORAL, { pos: [side * 0.98, 1.0, -0.2] });
    // Fender flares always; the tyres, hubs and treads only when the wheels are not drawn separately.
    for (const z of WHEEL_ZS) {
      b.add(new THREE.TorusGeometry(0.43, 0.05, 5, 14, Math.PI), NAVY_DEEP, { pos: [side * WHEEL_X, WHEEL_Y, z], rot: [0, Math.PI / 2, 0] });
      if (!withWheels) continue;
      b.add(cyl(0.36, 0.36, 0.26, 18), NAVY, { pos: [side * WHEEL_X, WHEEL_Y, z], rot: [0, 0, Math.PI / 2] });
      b.add(cyl(0.17, 0.17, 0.28, 12), CREAM, { pos: [side * WHEEL_X, WHEEL_Y, z], rot: [0, 0, Math.PI / 2] });
      b.add(sphere(0.045, 8, 6), GOLD, { pos: [side * 0.95, WHEEL_Y, z], scale: [0.5, 1, 1] });
      if (lite) continue;
      for (let k = 0; k < TREAD_BLOCKS; k++) {
        const a = (k / TREAD_BLOCKS) * Math.PI * 2;
        b.add(rbox(0.27, 0.07, 0.12, 0.015), NAVY_DEEP, { pos: [side * WHEEL_X, WHEEL_Y + Math.cos(a) * 0.37, z + Math.sin(a) * 0.37], rot: [a, 0, 0] });
      }
    }
    if (lite) continue;
    // Door seams, scalloped awning valance and the roof-edge bunting.
    b.add(rbox(0.012, 0.88, 0.012, 0.004), SEAM, { pos: [side * 0.783, 0.98, 0.5] });
    b.add(rbox(0.012, 0.88, 0.012, 0.004), SEAM, { pos: [side * 0.783, 0.98, 1.5] });
    for (let i = 0; i < 6; i++) b.add(cyl(0.07, 0.07, 0.03, 10), i % 2 === 0 ? TURQUOISE : CREAM, { pos: [side * 1.16, 1.66, -1.1 + i * 0.2], rot: [0, 0, Math.PI / 2 - side * 0.3], scale: [1, 1, 0.6] });
  }
  if (lite) return b.build();

  // Interior of the box: a flat-top grill, a fryer with a basket, a shelf with jars.
  b.add(rbox(0.5, 0.28, 0.55, 0.03), NAVY, { pos: [-0.45, 0.84, -1.2] });
  b.add(rbox(0.52, 0.03, 0.57, 0.01), '#9AA3B2', { pos: [-0.45, 0.995, -1.2] });
  b.add(rbox(0.42, 0.28, 0.5, 0.03), NAVY, { pos: [0.42, 0.84, -1.25] });
  b.add(rbox(0.3, 0.03, 0.34, 0.01), '#C9A24A', { pos: [0.42, 1.0, -1.25] });
  b.add(rbox(0.04, 0.04, 0.24, 0.01), NAVY_DEEP, { pos: [0.42, 1.06, -1.05] });
  b.add(rbox(1.4, 0.04, 0.22, 0.01), '#B4783C', { pos: [0, 1.5, -1.4] });
  ['#E4553F', '#F2C230', '#4E9A58', '#F6F1E6'].forEach((c, i) => b.add(cyl(0.05, 0.05, 0.13, 8), c, { pos: [-0.45 + i * 0.3, 1.585, -1.4] }));
  // Windshield wipers, antenna base and bunting.
  for (const x of [-0.3, 0.3]) b.add(rbox(0.5, 0.012, 0.02, 0.004), NAVY_DEEP, { pos: [x, 1.0, 1.53], rot: [0, 0, 0.12] });
  b.add(cyl(0.012, 0.012, 0.7, 5), NAVY_DEEP, { pos: [-0.7, 1.84, 0.85] });
  for (let i = 0; i < 7; i++) b.add(flag(0.26, 0.3), BUNTING[i % BUNTING.length]!, { pos: [0.88, 1.9, -1.45 + i * 0.3], rot: [0, Math.PI / 2, 0] });
  return b.build();
}

/**
 * Build the chrome parts: bumpers, grille slats, hubcap spokes, vent grille and mirror arms.
 * @param lite - skip the spokes and slats
 * @param withWheels - include the hubcap spokes (the default); the live truck draws them on the turning wheels
 * @returns merged geometry with vertex colours (drawn with a metallic material)
 */
export function buildFoodTruckChrome(lite: boolean, withWheels = true): THREE.BufferGeometry {
  const b = new ModelBuilder();
  b.add(rbox(1.78, 0.1, 0.16, 0.05), CHROME, { pos: [0, 0.47, 1.62] });
  b.add(rbox(1.78, 0.12, 0.14, 0.05), CHROME, { pos: [0, 0.48, -1.62] });
  for (const side of [-1, 1]) {
    b.add(cyl(0.14, 0.14, 0.03, 14), CHROME, { pos: [side * 0.5, 0.72, 1.55], rot: [Math.PI / 2, 0, 0] });
    b.add(rbox(0.06, 0.03, 0.1, 0.01), CHROME, { pos: [side * 0.92, 1.2, 1.3] });
    if (lite || !withWheels) continue;
    for (const z of WHEEL_ZS) {
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        b.add(rbox(0.03, 0.2, 0.03, 0.01), CHROME, { pos: [side * 0.945, WHEEL_Y + Math.cos(a) * 0.09, z + Math.sin(a) * 0.09], rot: [a, 0, 0] });
      }
    }
  }
  if (!lite) {
    for (let i = 0; i < 4; i++) b.add(rbox(0.8, 0.02, 0.03, 0.008), CHROME, { pos: [0, 0.68 + i * 0.045, 1.575] });
    for (let i = 0; i < 4; i++) b.add(rbox(0.5, 0.02, 0.03, 0.008), CHROME, { pos: [-0.3, 2.075, -1.14 + i * 0.1] });
  }
  return b.build();
}

/**
 * Build one wheel on its own, centred on its axle (the x axis), so it can turn. It is the same on
 * both faces (gold caps and spokes both sides), so one geometry serves the left and the right wheels.
 * @param lite - skip the treads
 * @returns the painted parts (tyre, hub, caps, treads), drawn with the body material
 */
export function buildFoodTruckWheel(lite: boolean): THREE.BufferGeometry {
  const b = new ModelBuilder();
  b.add(cyl(0.36, 0.36, 0.26, 18), NAVY, { rot: [0, 0, Math.PI / 2] });
  b.add(cyl(0.17, 0.17, 0.28, 12), CREAM, { rot: [0, 0, Math.PI / 2] });
  for (const side of [-1, 1]) b.add(sphere(0.045, 8, 6), GOLD, { pos: [side * 0.15, 0, 0], scale: [0.5, 1, 1] });
  if (!lite) {
    for (let k = 0; k < TREAD_BLOCKS; k++) {
      const a = (k / TREAD_BLOCKS) * Math.PI * 2;
      b.add(rbox(0.27, 0.07, 0.12, 0.015), NAVY_DEEP, { pos: [0, Math.cos(a) * 0.37, Math.sin(a) * 0.37], rot: [a, 0, 0] });
    }
  }
  return b.build();
}

/**
 * Build the chrome hubcap spokes of one wheel, centred on its axle, on both faces.
 * @returns the spokes, drawn with the metallic material (the lite truck has none)
 */
export function buildFoodTruckWheelSpokes(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      b.add(rbox(0.03, 0.2, 0.03, 0.01), CHROME, { pos: [side * 0.145, Math.cos(a) * 0.09, Math.sin(a) * 0.09], rot: [a, 0, 0] });
    }
  }
  return b.build();
}

/**
 * Build the glass: windshield, cab side windows and a pane over each serving hatch. Panes sit a
 * hair proud of their frames, so nothing is coplanar.
 * @returns merged geometry (colour ignored; the glass material tints)
 */
export function buildFoodTruckGlass(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  b.add(rbox(1.3, 0.44, 0.02, 0.01), '#FFFFFF', { pos: [0, 1.12, 1.52] });
  for (const side of [-1, 1]) {
    b.add(rbox(0.02, 0.44, 0.7, 0.01), '#FFFFFF', { pos: [side * 0.79, 1.12, 1.0] });
    b.add(rbox(0.02, 0.58, 1.28, 0.01), '#FFFFFF', { pos: [side * 0.83, 1.3, -0.5] });
  }
  return b.build();
}

/**
 * Build the lamps, all drawn unlit so they glow: headlights, tail lamps, awning bulbs, interior
 * ceiling lamps, grill glow, the roof sign's neon line and the beacon.
 * @param lite - skip the interior lamps and grill glow
 * @returns merged geometry with vertex colours
 */
export function buildFoodTruckLamps(lite: boolean): THREE.BufferGeometry {
  const b = new ModelBuilder();
  for (const side of [-1, 1]) {
    b.add(sphere(0.1, 8, 6), '#FFE8B4', { pos: [side * 0.5, 0.72, 1.56], scale: [1, 1, 0.6] });
    b.add(rbox(0.16, 0.2, 0.04, 0.02), '#E8493A', { pos: [side * 0.66, 0.9, -1.64] });
    for (let i = 0; i < 6; i++) b.add(sphere(0.045, 6, 5), WARM_LIGHT, { pos: [side * 1.16, 1.6, -1.1 + i * 0.2] });
  }
  b.add(rbox(0.9, 0.03, 0.02, 0.008), '#74D6E6', { pos: [0, 2.28, 0.36] });
  b.add(rbox(0.9, 0.03, 0.02, 0.008), '#F2A64A', { pos: [0, 2.0, 0.36] });
  b.add(sphere(0.07, 8, 6), '#F0A23F', { pos: [-0.6, 2.0, 0.3] });
  b.add(sphere(0.07, 8, 6), '#F0A23F', { pos: [0.6, 2.0, 0.3] });
  b.add(sphere(0.025, 6, 5), '#FF4A3A', { pos: [-0.7, 2.2, 0.85] });
  if (!lite) {
    b.add(sphere(0.07, 8, 6), '#F7D58C', { pos: [0, 1.73, -0.5] });
    b.add(sphere(0.07, 8, 6), '#F7D58C', { pos: [0, 1.73, -1.1] });
    b.add(rbox(0.4, 0.015, 0.45, 0.005), '#FF7A3A', { pos: [-0.45, 1.01, -1.2] });
  }
  return b.build();
}

/** The truck's shared materials (one set for every truck, like the other module-level materials). */
let sharedMaterials: { body: THREE.MeshStandardMaterial; chrome: THREE.MeshStandardMaterial; glass: THREE.MeshStandardMaterial } | null = null;

/**
 * Glass with a fresnel rim (edges are more opaque and brighter, centres see-through), a slight
 * tint and two wide, soft diagonal sky streaks (thin ones shimmer as the camera drifts), all computed in the shader: no textures.
 * @returns the glass material
 */
function makeGlassMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#CFEFF6', roughness: 0.3, metalness: 0.05, transparent: true, opacity: 0.14, depthWrite: false, emissive: '#9FDCEB', emissiveIntensity: 0.04 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlassLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlassLocal = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlassLocal;')
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
float glassFres = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 3.0);
float glassS = (vGlassLocal.x + vGlassLocal.z) * 0.7 + vGlassLocal.y * 1.5;
float glassStreak = smoothstep(0.2, 0.0, abs(fract(glassS * 0.9) - 0.5)) * 0.6 + smoothstep(0.12, 0.0, abs(fract(glassS * 0.9 + 0.31) - 0.5)) * 0.4;
gl_FragColor.rgb += vec3(0.85, 0.96, 1.0) * (glassFres * 0.35 + glassStreak * 0.22);
gl_FragColor.a = clamp(gl_FragColor.a + glassFres * 0.3 + glassStreak * 0.15, 0.0, 0.7);`,
      );
  };
  return m;
}

/**
 * The truck's materials, created on first use.
 * @returns body (matte painted), chrome (metallic) and glass materials
 */
export function truckMaterials(): NonNullable<typeof sharedMaterials> {
  sharedMaterials ??= {
    body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05 }),
    chrome: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.9 }),
    glass: makeGlassMaterial(),
  };
  return sharedMaterials;
}

/** What the component needs to move things that depend on driving. */
export interface TruckDrive {
  /** True while the truck is moving (map); read every frame without re-rendering. */
  current: boolean;
  /**
   * Distance the truck has rolled so far, in truck units, if the host knows it. The wheels turn
   * by exactly that distance, so they slow down as the truck brakes. Without it, the wheels spin
   * at a steady rate while `current` is true.
   */
  roll?: number;
}

/**
 * The food truck with its glow and light effects: the four geometries, additive glow sprites on
 * the headlights, tail lamps, interior and beacon, and while `drive.current` is true a pool of
 * light on the ground ahead plus a few exhaust puffs. The blinking beacon and the puffs are off
 * under reduced motion. No real lights are added. Children are placed in the truck's own
 * coordinates (the title screen puts the chef inside).
 * @param props.lite - low-detail geometry and fewer sprites (the map)
 * @param props.drive - driving flag; omit for a parked truck
 * @param props.reduced - no blinking, no puffs
 * @param props.children - things inside or on the truck
 */
export function FoodTruck({ lite = false, drive, reduced, children }: { lite?: boolean; drive?: TruckDrive; reduced: boolean; children?: ReactNode }) {
  const mats = truckMaterials();
  const geos = useMemo(
    () => ({
      body: buildFoodTruckBody(lite, false),
      chrome: buildFoodTruckChrome(lite, false),
      glass: buildFoodTruckGlass(),
      lamps: buildFoodTruckLamps(lite),
      wheel: buildFoodTruckWheel(lite),
      spokes: lite ? null : buildFoodTruckWheelSpokes(),
    }),
    [lite],
  );
  // The wheels are two instanced meshes (paint and chrome) of four wheels each, turned by rewriting the instance matrices.
  const wheelPaint = useRef<THREE.InstancedMesh>(null);
  const wheelChrome = useRef<THREE.InstancedMesh>(null);
  const wheelAngle = useRef({ now: 0, written: Number.NaN });
  const glowTex = useMemo(buildSoftGlowTexture, []);
  const glow = useMemo(() => {
    const make = (color: string, opacity: number): THREE.SpriteMaterial => new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
    return {
      head: make(GLOW.headlight.color, GLOW.headlight.opacity),
      tail: make(GLOW.tail.color, GLOW.tail.opacity),
      interior: make(GLOW.interior.color, GLOW.interior.opacity),
      beacon: make(GLOW.beacon.color, reduced ? GLOW.beacon.highOpacity * 0.6 : GLOW.beacon.lowOpacity),
      pool: new THREE.MeshBasicMaterial({ map: glowTex, color: GLOW.pool.color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      puffs: Array.from({ length: GLOW.puff.count }, () => new THREE.SpriteMaterial({ map: glowTex, color: GLOW.puff.color, transparent: true, opacity: 0, depthWrite: false })),
    };
  }, [glowTex, reduced]);
  const pool = useRef<THREE.Mesh>(null);
  const puffs = useRef<(THREE.Sprite | null)[]>([]);
  // Per puff: when it was born (-1 when free) and how far the truck had rolled then; plus the rate limit and the map's stand-in distance.
  const puffState = useRef(Array.from({ length: GLOW.puff.count }, () => ({ born: -1, roll0: 0 })));
  const trail = useRef({ lastSpawn: -10, virtualRoll: 0 });
  useEffect(
    () => () => {
      Object.values(geos).forEach((g) => g?.dispose());
      [glow.head, glow.tail, glow.interior, glow.beacon, glow.pool, ...glow.puffs].forEach((m) => m.dispose());
      glowTex.dispose();
    },
    [geos, glow, glowTex],
  );

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const driving = !!drive?.current;
    // Wheels: by the distance rolled when the host reports it, else at a steady rate while driving.
    const w = wheelAngle.current;
    if (!reduced) {
      if (drive?.roll !== undefined) w.now = drive.roll / WHEEL_ROLL_RADIUS;
      else if (driving) w.now += WHEEL_DEFAULT_SPIN * Math.min(delta, 0.05);
    }
    if (w.now !== w.written) {
      w.written = w.now;
      for (const mesh of [wheelPaint.current, wheelChrome.current]) {
        if (!mesh) continue;
        let i = 0;
        for (const side of WHEEL_SIDES) {
          for (const z of WHEEL_ZS) {
            // Rolling forward (+z) is a positive turn about the x axis; both sides turn the same way.
            WHEEL_EULER.set(w.now, 0, 0);
            WHEEL_MATRIX.compose(WHEEL_POS.set(side * WHEEL_X, WHEEL_Y, z), WHEEL_QUAT.setFromEuler(WHEEL_EULER), WHEEL_ONE);
            mesh.setMatrixAt(i, WHEEL_MATRIX);
            i += 1;
          }
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    // A smooth pulse, not an on/off step: a hard strobe on a small bright sprite reads as flicker.
    if (!reduced) glow.beacon.opacity = GLOW.beacon.lowOpacity + (GLOW.beacon.highOpacity - GLOW.beacon.lowOpacity) * (0.5 + 0.5 * Math.sin(t * GLOW.beacon.blinkHz * Math.PI * 2));
    const goal = driving ? GLOW.pool.opacity : 0;
    glow.pool.opacity = reduced ? goal : THREE.MathUtils.damp(glow.pool.opacity, goal, GLOW.pool.easeRate, Math.min(delta, 0.05));
    if (pool.current) pool.current.visible = glow.pool.opacity > 0.01;
    // Smoke trail. A puff is born at the exhaust and then stays where it is in the world, so as the
    // truck rolls on (forward is +z in its own frame) the puff slides back along -z. The distance is
    // the host's `roll`, or a stand-in that grows at the wheels' steady rate (the map). Puffs finish
    // their fade after the truck stops, so the trail thins out instead of vanishing.
    const tr = trail.current;
    if (drive?.roll === undefined && driving && !reduced) tr.virtualRoll += WHEEL_DEFAULT_SPIN * WHEEL_ROLL_RADIUS * Math.min(delta, 0.05);
    const rolled = drive?.roll ?? tr.virtualRoll;
    const emit = driving && !reduced;
    glow.puffs.forEach((m, i) => {
      const s = puffs.current[i];
      const st = puffState.current[i];
      if (!s || !st) return;
      if (st.born < 0) {
        if (!emit || t - tr.lastSpawn < GLOW.puff.life / GLOW.puff.count) {
          m.opacity = 0;
          return;
        }
        st.born = t;
        st.roll0 = rolled;
        tr.lastSpawn = t;
      }
      const age = (t - st.born) / GLOW.puff.life;
      if (age >= 1) {
        st.born = -1;
        m.opacity = 0;
        return;
      }
      s.position.set(EXHAUST_POS[0], EXHAUST_POS[1] + age * GLOW.puff.rise, EXHAUST_POS[2] - (rolled - st.roll0));
      const size = GLOW.puff.start + age * GLOW.puff.grow;
      s.scale.set(size, size, 1);
      // Fades in over the first moments (no pop), then thins out.
      m.opacity = GLOW.puff.opacity * (1 - age) * Math.min(1, age * 8);
    });
  });

  return (
    <group>
      <mesh geometry={geos.body} material={mats.body} raycast={() => null} />
      <mesh geometry={geos.chrome} material={mats.chrome} raycast={() => null} />
      <mesh geometry={geos.lamps} material={lampMat} raycast={() => null} />
      <instancedMesh ref={wheelPaint} args={[geos.wheel, mats.body, 4]} frustumCulled={false} raycast={() => null} />
      {geos.spokes && <instancedMesh ref={wheelChrome} args={[geos.spokes, mats.chrome, 4]} frustumCulled={false} raycast={() => null} />}
      <mesh geometry={geos.glass} material={mats.glass} renderOrder={2} raycast={() => null} />
      {[-0.5, 0.5].map((x) => (
        <sprite key={`h${x}`} material={glow.head} position={[x, 0.72, 1.62]} scale={[GLOW.headlight.scale, GLOW.headlight.scale, 1]} raycast={() => null} />
      ))}
      {[-0.66, 0.66].map((x) => (
        <sprite key={`t${x}`} material={glow.tail} position={[x, 0.9, -1.7]} scale={[GLOW.tail.scale, GLOW.tail.scale, 1]} raycast={() => null} />
      ))}
      <sprite material={glow.beacon} position={[-0.6, 2.0, 0.3]} scale={[GLOW.beacon.scale, GLOW.beacon.scale, 1]} raycast={() => null} />
      {!lite && <sprite material={glow.interior} position={[0, 1.4, -0.6]} scale={[GLOW.interior.scale, GLOW.interior.scale, 1]} raycast={() => null} />}
      {/* Light pool on the ground ahead: a flat glow stretched along the direction of travel. */}
      <mesh ref={pool} material={glow.pool} position={[0, 0.04, GLOW.pool.ahead]} rotation={[-Math.PI / 2, 0, 0]} scale={[GLOW.pool.width, GLOW.pool.length, 1]} visible={false} raycast={() => null}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      {glow.puffs.map((m, i) => (
        <sprite
          key={i}
          ref={(s) => {
            puffs.current[i] = s;
          }}
          material={m}
          position={EXHAUST_POS}
          raycast={() => null}
        />
      ))}
      {children}
    </group>
  );
}
