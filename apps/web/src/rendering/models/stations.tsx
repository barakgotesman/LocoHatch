import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { LevelDef, StationDef, StationKind } from '@loco/shared';
import { COOK, STATION, THING } from '../ids';
import type { GameHost } from '../../features/play/host';
import { MAT_KEYS, MATERIALS, glowMat, lampMat, puffMat } from '../materials';
import type { MatKey } from '../materials';
import { usePrefersReducedMotion } from '../motion';
import { FOOD, STATION_COLOR } from '../theme';
import type { Theme } from '../theme';
import { ModelBuilder, cyl, lathe, rbox, ring, shade, sphere } from './build';

/**
 * Station models, one builder per `StationDef['kind']`. All stations of one kind are drawn as an
 * InstancedMesh per material, so the whole kitchen costs about two draw calls per station KIND
 * instead of per station. These meshes are decoration only: taps are caught by the invisible
 * hit box in Scene's Station, so every mesh here ignores raycasts.
 */

/** Top height for a kind without a model of its own. */
const DEFAULT_TOP = 0.62;

/** Where food sits on each kind (top surface height). Shared with Scene so food lands on it. */
const TOPS: Record<StationKind, number> = {
  [STATION.crate]: 0.62,
  [STATION.counter]: 0.55,
  [STATION.grill]: 0.62,
  [STATION.board]: 0.59,
  [STATION.plateRack]: 0.62,
  [STATION.hatch]: 0.62,
  [STATION.trash]: 0.7,
  [STATION.extinguisher]: 0.62,
  [STATION.fryer]: 0.62,
  [STATION.toaster]: 0.62,
  [STATION.oven]: 0.62,
  [STATION.sauce]: 0.55,
  [STATION.tap]: 0.55,
  [STATION.blender]: 0.55,
  [STATION.pizzaTable]: 0.58,
  [STATION.sink]: 0.55,
  [STATION.generator]: 0.62,
  [STATION.fuseBox]: 0.62,
  [STATION.cart]: 0.5,
};

/**
 * Height of a station's top surface, where held food is drawn.
 * @param kind - station kind
 * @returns height in tile units
 */
export function stationTop(kind: string): number {
  return Object.hasOwn(TOPS, kind) ? TOPS[kind as StationKind] : DEFAULT_TOP;
}

/** Hot surface drawn with the glow material, tinted per station by what is on it. */
const HEAT = { grill: 'grill', oil: 'oil' } as const;
type HeatKind = (typeof HEAT)[keyof typeof HEAT];

/** A built station model: merged geometry per material slot, plus an optional hot surface. */
interface StationModel {
  parts: Partial<Record<MatKey, THREE.BufferGeometry>>;
  heat?: { geometry: THREE.BufferGeometry; kind: HeatKind };
  lamp?: THREE.BufferGeometry;
}

/** One builder per material slot, so a model can mix steel, wood and paint. */
interface Builders {
  matte: ModelBuilder;
  steel: ModelBuilder;
  wood: ModelBuilder;
  /** Unlit accents (pilot lights), merged across the whole level into one draw call. */
  lamp: ModelBuilder;
}

/** Brass for knobs and hinges, and the pale panel tone drawn on cabinet fronts. */
const BRASS = '#F2C14E';
const PANEL = '#FFFFFF';

/**
 * A row of rivet heads along x.
 * @param b - steel builder
 * @param y - height
 * @param z - face the rivets sit on
 * @param xs - rivet positions
 */
function rivets(b: ModelBuilder, y: number, z: number, xs: readonly number[]): void {
  for (const x of xs) b.add(sphere(0.018, 6, 4), '#EEF1F6', { pos: [x, y, z], scale: [1, 1, 0.6] });
}

/**
 * Shared base for counter-like stations: a chunky painted cabinet with two drawers, brass knobs
 * and a dark kick plate, topped by an overhanging butcher-block slab with a darker edge band.
 * +z faces the camera. The slab top is the surface food sits on, so it stays plain and bright.
 * @param b - builders
 * @param t - theme
 * @param top - height of the slab top
 */
function cabinet(b: Builders, t: Theme, top: number): void {
  const body = top - 0.075;
  b.matte.add(rbox(0.9, body, 0.9, 0.05), t.cabinet, { pos: [0, body / 2, 0] });
  // Kick plate and a pale bead along the cabinet top, so the painted box has a trim line.
  b.matte.add(rbox(0.88, 0.07, 0.04, 0.015), t.steelDark, { pos: [0, 0.04, 0.45] });
  b.matte.add(rbox(0.93, 0.025, 0.93, 0.01), PANEL, { pos: [0, body - 0.01, 0] });
  // Two drawer fronts with brass knobs.
  for (const y of [body - 0.15, body - 0.3]) {
    b.matte.add(rbox(0.72, 0.12, 0.03, 0.02), '#FFFFFF', { pos: [0, y, 0.455] });
    b.matte.add(rbox(0.66, 0.085, 0.032, 0.015), t.cabinet, { pos: [0, y, 0.462] });
    // A bar handle on two posts.
    for (const x of [-0.09, 0.09]) b.steel.add(sphere(0.022, 6, 5), BRASS, { pos: [x, y, 0.48] });
    b.steel.add(cyl(0.012, 0.012, 0.2, 6), BRASS, { pos: [0, y, 0.497], rot: [0, 0, Math.PI / 2] });
  }
  // Brass corner guards and the screws that hold them.
  for (const x of [-0.43, 0.43]) {
    b.steel.add(rbox(0.05, body - 0.05, 0.05, 0.015), BRASS, { pos: [x, body / 2, 0.435] });
    rivets(b.steel, body - 0.07, 0.465, [x]);
    rivets(b.steel, 0.1, 0.465, [x]);
  }
  // Laminate top: a deep-colored rim slab with a pale cream inset, so every counter is outlined
  // against the floor and food sits on a bright, plain surface.
  b.matte.add(rbox(0.98, 0.075, 0.98, 0.03), t.cabinet, { pos: [0, top - 0.0375, 0] });
  b.matte.add(rbox(0.88, 0.02, 0.88, 0.01), '#FFF6E2', { pos: [0, top - 0.008, 0] });
}

/** Builders keyed by station kind. */
/** Plates drawn in a rack when nothing says otherwise (menus, tutorial pictures): the original full look. */
const FULL_RACK = 8;
/** Most plates a rack stack can show; a bigger pool is drawn as a full rack. */
export const MAX_RACK_PLATES = 12;

/**
 * Rack body with `count` plates in two dowelled stacks: the shape of the stack tells how many
 * plates are left (no text, never colour alone). The plates are part of the merged model, and the
 * game swaps the whole geometry when the count changes, so the rack never costs extra draw calls.
 * @param b - builders
 * @param t - theme
 * @param count - plates to show, split over the two stacks (left first)
 * @returns nothing: a rack has no hot surface (the type matches the other builders)
 */
function plateRack(b: Builders, t: Theme, count: number): undefined {
  cabinet(b, t, 0.5);
  const shown = Math.max(0, Math.min(MAX_RACK_PLATES, count));
  const left = Math.ceil(shown / 2);
  for (const [x, n] of [[-0.18, left], [0.2, shown - left]] as const) {
    for (let i = 0; i < n; i++) {
      b.matte.add(lathe([[0, 0], [0.16, 0], [0.2, 0.02], [0.21, 0.03], [0, 0.03]], 18), FOOD.plate, { pos: [x, 0.5 + i * 0.034, 0] });
      b.matte.add(ring(0.185, 0.012, 18), t.wainscot, { pos: [x, 0.52 + i * 0.034, 0] });
    }
    // The dowels stay when a stack is empty, so a bare rack still reads as a plate rack.
    for (const dz of [-1, 1]) b.steel.add(cyl(0.012, 0.012, 0.26, 6), t.steel, { pos: [x, 0.63, dz * 0.23] });
  }
  return undefined;
}

/** Most dirty plates a sink pile can show; a bigger count is drawn as a full pile. */
export const MAX_DIRTY_PLATES = 8;

/**
 * Sink with `count` dirty plates piled on its left: a steel basin with a tap on the right and a
 * crooked, stained stack on the left. The pile is tilted plate by plate with brown scraps on top,
 * so "dirty" is a shape (a leaning, lumpy pile) and never colour alone, and its height is the count.
 * Part of one merged model; the game swaps the geometry when the count changes.
 * @param b - builders
 * @param t - theme
 * @param count - dirty plates to show
 * @returns nothing: a sink has no hot surface
 */
function sink(b: Builders, t: Theme, count: number): undefined {
  cabinet(b, t, TOPS[STATION.sink]);
  // Basin: a dark recess in a steel rim, filled with soapy water and bubbles, and a gooseneck tap.
  b.steel.add(rbox(0.5, 0.04, 0.5, 0.015), t.steel, { pos: [0.2, 0.56, 0.0] });
  b.matte.add(rbox(0.4, 0.03, 0.4, 0.01), '#6FB7D9', { pos: [0.2, 0.57, 0.0] });
  for (const [x, z, r] of [[0.12, 0.08, 0.05], [0.28, -0.06, 0.04], [0.22, 0.12, 0.03]] as const) b.matte.add(sphere(r, 8, 6), '#FFFFFF', { pos: [x, 0.6, z], scale: [1, 0.8, 1] });
  b.steel.add(cyl(0.03, 0.03, 0.34, 8), t.steel, { pos: [0.2, 0.74, -0.34] });
  b.steel.add(cyl(0.025, 0.025, 0.2, 8), t.steel, { pos: [0.2, 0.9, -0.25], rot: [Math.PI / 2, 0, 0] });
  // The dirty pile.
  const shown = Math.max(0, Math.min(MAX_DIRTY_PLATES, count));
  for (let i = 0; i < shown; i++) {
    const tilt = (i % 2 ? 1 : -1) * 0.07;
    const y = 0.56 + i * 0.045;
    b.matte.add(lathe([[0, 0], [0.16, 0], [0.2, 0.02], [0.21, 0.03], [0, 0.03]], 14), '#CFC6B4', { pos: [-0.22 + (i % 3 - 1) * 0.02, y, 0], rot: [tilt, 0, -tilt] });
    // Scraps of food stuck to the plate.
    b.matte.add(sphere(0.045, 6, 4), '#7A4A22', { pos: [-0.22 + (i % 3) * 0.06 - 0.06, y + 0.04, 0.05 - (i % 2) * 0.1], scale: [1.4, 0.5, 1] });
  }
  return undefined;
}

const BUILDERS: Record<StationKind,(b: Builders, t: Theme) => StationModel['heat'] | undefined> = {
  // The rail cart moves, so it is drawn by MoversLayer (models/movers.tsx), not as a fixed station.
  [STATION.cart]: () => undefined,

  [STATION.counter]: (b, t) => {
    cabinet(b, t, TOPS[STATION.counter]);
    // A striped cloth folded over the front edge; the top stays clear for food.
    b.matte.add(rbox(0.2, 0.24, 0.02, 0.008), '#FFFFFF', { pos: [0.24, 0.36, 0.508] });
    for (const y of [0.29, 0.33]) b.matte.add(rbox(0.2, 0.018, 0.024, 0.006), t.accent, { pos: [0.24, y, 0.509] });
  },

  [STATION.board]: (b, t) => {
    cabinet(b, t, TOPS[STATION.counter]);
    // Thick end-grain board with a darker edge band and a juice groove.
    b.wood.add(rbox(0.8, 0.045, 0.62, 0.02), t.wood, { pos: [0, 0.5725, 0] });
    b.wood.add(rbox(0.7, 0.004, 0.52, 0.002), t.woodDark, { pos: [0, 0.596, 0] });
    b.wood.add(rbox(0.66, 0.006, 0.48, 0.002), t.wood, { pos: [0, 0.598, 0] });
    // Handle nub, a knife resting along the front edge and a little bowl with scraps.
    b.wood.add(rbox(0.12, 0.045, 0.1, 0.02), t.wood, { pos: [-0.4, 0.5725, 0.0] });
    b.steel.add(rbox(0.3, 0.012, 0.06, 0.005), '#E6EAF0', { pos: [0.06, 0.61, 0.25], rot: [0, -0.12, 0] });
    b.matte.add(rbox(0.14, 0.03, 0.045, 0.012), '#E8432E', { pos: [-0.17, 0.615, 0.28], rot: [0, -0.12, 0] });
    b.matte.add(cyl(0.07, 0.05, 0.05, 10), t.accent, { pos: [0.33, 0.62, -0.27] });
    b.matte.add(sphere(0.04, 6, 5), FOOD.lettuce, { pos: [0.33, 0.655, -0.27] });
  },

  [STATION.grill]: (b, t) => {
    b.matte.add(rbox(0.92, 0.5, 0.92, 0.05), t.steelDark, { pos: [0, 0.25, 0] });
    // Red hazard band around the middle and a chrome rim so the grill reads as a hot appliance.
    b.matte.add(rbox(0.94, 0.07, 0.94, 0.03), STATION_COLOR.knob, { pos: [0, 0.42, 0] });
    b.steel.add(rbox(0.98, 0.07, 0.98, 0.025), t.steel, { pos: [0, 0.535, 0] });
    b.steel.add(rbox(0.8, 0.14, 0.03, 0.01), t.steel, { pos: [0, 0.3, 0.465] });
    // Backsplash with vents, and side handles.
    b.steel.add(rbox(0.96, 0.24, 0.07, 0.025), t.steel, { pos: [0, 0.72, -0.43] });
    for (let i = 0; i < 4; i++) b.matte.add(rbox(0.14, 0.02, 0.02, 0.006), t.steelDark, { pos: [-0.3 + i * 0.2, 0.74, -0.39] });
    for (const x of [-0.5, 0.5]) b.steel.add(rbox(0.04, 0.04, 0.5, 0.015), '#D8DEE8', { pos: [x, 0.4, 0] });
    // Grate bars over the glowing plate.
    for (let i = 0; i < 7; i++) b.matte.add(rbox(0.05, 0.035, 0.8, 0.012), '#22252C', { pos: [(i - 3) * 0.115, 0.6, 0] });
    b.matte.add(rbox(0.82, 0.035, 0.05, 0.012), '#22252C', { pos: [0, 0.6, 0.38] });
    b.matte.add(rbox(0.82, 0.035, 0.05, 0.012), '#22252C', { pos: [0, 0.6, -0.38] });
    // Control knobs face the camera, with a pale ring each.
    for (let i = -1; i <= 1; i++) {
      b.matte.add(cyl(0.06, 0.06, 0.02, 10), '#FFFFFF', { pos: [i * 0.22, 0.3, 0.48], rot: [Math.PI / 2, 0, 0] });
      b.matte.add(cyl(0.045, 0.05, 0.06, 10), STATION_COLOR.knob, { pos: [i * 0.22, 0.3, 0.5], rot: [Math.PI / 2, 0, 0] });
    }
    // Rivets along the hazard band, a grease tray, and a spatula hooked on the right side.
    rivets(b.steel, 0.42, 0.475, [-0.4, -0.24, -0.08, 0.08, 0.24, 0.4]);
    b.steel.add(rbox(0.56, 0.07, 0.05, 0.015), '#AEB6C4', { pos: [0, 0.13, 0.475] });
    b.matte.add(rbox(0.16, 0.025, 0.03, 0.01), '#22252C', { pos: [0, 0.15, 0.51] });
    b.steel.add(rbox(0.02, 0.2, 0.025, 0.008), '#D8DEE8', { pos: [0.5, 0.34, 0.22] });
    b.steel.add(rbox(0.015, 0.11, 0.11, 0.005), '#D8DEE8', { pos: [0.505, 0.19, 0.22] });
    b.wood.add(rbox(0.035, 0.11, 0.04, 0.012), t.woodDark, { pos: [0.505, 0.47, 0.22] });
    // Indicator lights beside the knobs.
    for (const x of [-0.37, 0.37]) b.lamp.add(sphere(0.025, 8, 6), '#FFB02E', { pos: [x, 0.3, 0.485] });
    const heat = new ModelBuilder().add(rbox(0.78, 0.02, 0.74, 0.008), '#FFFFFF', { pos: [0, 0.578, 0] }).build();
    return { geometry: heat, kind: HEAT.grill };
  },

  [STATION.fryer]: (b, t) => {
    b.steel.add(rbox(0.92, 0.52, 0.92, 0.05), t.steel, { pos: [0, 0.26, 0] });
    // Golden front panel with a dark kick and a splash guard at the back.
    b.matte.add(rbox(0.8, 0.3, 0.04, 0.02), '#F2B630', { pos: [0, 0.3, 0.46] });
    b.steel.add(rbox(0.96, 0.26, 0.07, 0.025), t.steel, { pos: [0, 0.74, -0.43] });
    b.matte.add(rbox(0.86, 0.07, 0.04, 0.015), t.steelDark, { pos: [0, 0.045, 0.45] });
    // Raised rim around a sunken oil well.
    b.steel.add(rbox(0.96, 0.1, 0.16, 0.03), t.steel, { pos: [0, 0.57, 0.4] });
    b.steel.add(rbox(0.96, 0.1, 0.16, 0.03), t.steel, { pos: [0, 0.57, -0.4] });
    b.steel.add(rbox(0.16, 0.1, 0.66, 0.03), t.steel, { pos: [0.4, 0.57, 0] });
    b.steel.add(rbox(0.16, 0.1, 0.66, 0.03), t.steel, { pos: [-0.4, 0.57, 0] });
    // Wire basket rim and its long handle reaching out to the front.
    b.steel.add(rbox(0.6, 0.02, 0.02, 0.008), '#D8DEE8', { pos: [0, 0.6, 0.3] });
    b.steel.add(rbox(0.6, 0.02, 0.02, 0.008), '#D8DEE8', { pos: [0, 0.6, -0.3] });
    b.steel.add(rbox(0.02, 0.02, 0.6, 0.008), '#D8DEE8', { pos: [0.3, 0.6, 0] });
    b.steel.add(rbox(0.02, 0.02, 0.6, 0.008), '#D8DEE8', { pos: [-0.3, 0.6, 0] });
    b.steel.add(rbox(0.03, 0.03, 0.22, 0.01), '#D8DEE8', { pos: [0, 0.64, 0.4], rot: [0.35, 0, 0] });
    b.matte.add(rbox(0.07, 0.06, 0.2, 0.025), '#E8432E', { pos: [0, 0.69, 0.56], rot: [0.35, 0, 0] });
    // Bubbles frozen on the oil surface: pale gold beads that make the oil look alive.
    for (const [x, z, r] of [[-0.2, -0.1, 0.035], [0.15, 0.12, 0.03], [0.22, -0.2, 0.028], [-0.12, 0.2, 0.026]] as const) {
      b.matte.add(sphere(r, 6, 5), '#FFF1B8', { pos: [x, 0.575, z], scale: [1, 0.5, 1] });
    }
    // Front panel: thermostat knob and a pilot light.
    b.matte.add(cyl(0.05, 0.055, 0.05, 10), STATION_COLOR.knob, { pos: [-0.22, 0.32, 0.49], rot: [Math.PI / 2, 0, 0] });
    b.lamp.add(sphere(0.032, 8, 6), '#7CFF8A', { pos: [0.22, 0.32, 0.49] });
    b.lamp.add(sphere(0.022, 8, 6), '#FFB02E', { pos: [0.12, 0.32, 0.49] });
    // Basket mesh seen in the oil, a drain tap and rivets on the steel.
    for (const x of [-0.15, 0, 0.15]) b.steel.add(rbox(0.012, 0.008, 0.56, 0.003), '#8E96A6', { pos: [x, 0.578, 0] });
    for (const z of [-0.15, 0, 0.15]) b.steel.add(rbox(0.56, 0.008, 0.012, 0.003), '#8E96A6', { pos: [0, 0.578, z] });
    b.steel.add(cyl(0.03, 0.03, 0.08, 8), '#C9CFDA', { pos: [0, 0.14, 0.49], rot: [Math.PI / 2, 0, 0] });
    b.matte.add(rbox(0.03, 0.09, 0.03, 0.01), STATION_COLOR.knob, { pos: [0, 0.17, 0.53] });
    rivets(b.steel, 0.485, 0.465, [-0.4, -0.2, 0, 0.2, 0.4]);
    const heat = new ModelBuilder().add(rbox(0.66, 0.02, 0.66, 0.008), '#FFFFFF', { pos: [0, 0.565, 0] }).build();
    return { geometry: heat, kind: HEAT.oil };
  },

  [STATION.toaster]: (b, t) => {
    // A sandwich press: a warm orange body with a glowing plate, its lid propped open at the back.
    b.matte.add(rbox(0.92, 0.52, 0.92, 0.05), '#E07B39', { pos: [0, 0.26, 0] });
    b.matte.add(rbox(0.94, 0.06, 0.94, 0.03), t.steelDark, { pos: [0, 0.4, 0] });
    b.steel.add(rbox(0.98, 0.07, 0.98, 0.025), t.steel, { pos: [0, 0.535, 0] });
    b.matte.add(rbox(0.86, 0.07, 0.04, 0.015), t.steelDark, { pos: [0, 0.045, 0.45] });
    // Two slot ridges on the plate and the lid standing open behind it.
    for (const x of [-0.18, 0.18]) b.matte.add(rbox(0.05, 0.04, 0.7, 0.012), '#22252C', { pos: [x, 0.6, 0] });
    b.steel.add(rbox(0.9, 0.3, 0.06, 0.02), t.steel, { pos: [0, 0.78, -0.42], rot: [0.22, 0, 0] });
    b.matte.add(rbox(0.7, 0.2, 0.02, 0.01), t.steelDark, { pos: [0, 0.78, -0.38], rot: [0.22, 0, 0] });
    for (const x of [-0.44, 0.44]) b.steel.add(rbox(0.05, 0.1, 0.1, 0.015), '#D8DEE8', { pos: [x, 0.64, -0.4] });
    // Lever knob, dial and pilot lamps on the front.
    b.matte.add(cyl(0.05, 0.055, 0.05, 10), STATION_COLOR.knob, { pos: [-0.22, 0.3, 0.49], rot: [Math.PI / 2, 0, 0] });
    b.matte.add(cyl(0.045, 0.05, 0.05, 10), '#FFFFFF', { pos: [0.05, 0.3, 0.49], rot: [Math.PI / 2, 0, 0] });
    b.lamp.add(sphere(0.03, 8, 6), '#FFB02E', { pos: [0.28, 0.3, 0.485] });
    rivets(b.steel, 0.42, 0.475, [-0.36, -0.12, 0.12, 0.36]);
    const heat = new ModelBuilder().add(rbox(0.7, 0.02, 0.66, 0.008), '#FFFFFF', { pos: [0, 0.578, 0] }).build();
    return { geometry: heat, kind: HEAT.grill };
  },

  [STATION.oven]: (b, t) => {
    // A brick pizza oven: a red-brick base, a round baking stone that glows, and a barrel-vault
    // hood standing behind it so the pizza on the stone stays in plain view.
    b.matte.add(rbox(0.92, 0.5, 0.92, 0.05), '#B5543A', { pos: [0, 0.25, 0] });
    for (const y of [0.1, 0.2, 0.3, 0.4]) b.matte.add(rbox(0.94, 0.012, 0.94, 0.005), '#E8C9A8', { pos: [0, y, 0] });
    b.matte.add(rbox(0.86, 0.07, 0.04, 0.015), t.steelDark, { pos: [0, 0.045, 0.45] });
    b.steel.add(rbox(0.98, 0.08, 0.98, 0.025), t.steel, { pos: [0, 0.54, 0] });
    b.matte.add(cyl(0.4, 0.4, 0.03, 20), '#8C6B52', { pos: [0, 0.585, 0] });
    // The hood: two walls, a vault on top and a chimney, all behind the stone.
    for (const x of [-0.42, 0.42]) b.matte.add(rbox(0.1, 0.5, 0.36, 0.03), '#B5543A', { pos: [x, 0.85, -0.3] });
    b.matte.add(rbox(0.94, 0.12, 0.4, 0.04), '#B5543A', { pos: [0, 1.16, -0.3] });
    b.matte.add(rbox(0.7, 0.4, 0.06, 0.02), t.steelDark, { pos: [0, 0.85, -0.46] });
    b.steel.add(cyl(0.09, 0.1, 0.34, 10), t.steel, { pos: [0.3, 1.4, -0.3] });
    // A thermometer dial and a pilot light on the front.
    b.matte.add(cyl(0.055, 0.055, 0.02, 12), '#FFFFFF', { pos: [-0.2, 0.3, 0.47], rot: [Math.PI / 2, 0, 0] });
    b.matte.add(rbox(0.012, 0.05, 0.012, 0.004), STATION_COLOR.knob, { pos: [-0.2, 0.31, 0.485], rot: [0, 0, 0.6] });
    b.lamp.add(sphere(0.03, 8, 6), '#FFB02E', { pos: [0.2, 0.3, 0.475] });
    const heat = new ModelBuilder().add(cyl(0.37, 0.37, 0.02, 20), '#FFFFFF', { pos: [0, 0.6, 0] }).build();
    return { geometry: heat, kind: HEAT.grill };
  },

  [STATION.pizzaTable]: (b, t) => {
    cabinet(b, t, TOPS[STATION.pizzaTable]);
    // A marble slab dusted with flour, a rolling pin along the front and bowls of toppings at the back.
    b.matte.add(rbox(0.84, 0.03, 0.84, 0.012), '#F2F0EA', { pos: [0, 0.57, 0] });
    for (const [x, z, r] of [[-0.2, 0.1, 0.05], [0.18, -0.05, 0.04], [0.05, 0.22, 0.03]] as const) {
      b.matte.add(cyl(r, r, 0.006, 8), '#FFFFFF', { pos: [x, 0.588, z] });
    }
    b.wood.add(cyl(0.035, 0.035, 0.5, 10), t.wood, { pos: [0, 0.625, 0.32], rot: [0, 0, Math.PI / 2] });
    for (const x of [-0.3, 0.3]) b.wood.add(cyl(0.02, 0.02, 0.1, 8), t.woodDark, { pos: [x, 0.625, 0.32], rot: [0, 0, Math.PI / 2] });
    const bowls = [['#E2362B', -0.3], ['#F2B92E', 0], ['#4FA844', 0.3]] as const;
    for (const [color, x] of bowls) {
      b.matte.add(cyl(0.11, 0.08, 0.09, 10), '#FFFFFF', { pos: [x, 0.66, -0.33] });
      b.matte.add(sphere(0.085, 8, 5), color, { pos: [x, 0.7, -0.33], scale: [1, 0.55, 1] });
    }
  },

  [STATION.generator]: (b, t) => {
    // A chunky yellow generator on a steel frame: a hooded body, a vented grille, an exhaust stack
    // and a pull-cord. Scenery only (not tappable), so it reads as "the machine that makes power".
    b.steel.add(rbox(0.96, 0.08, 0.96, 0.02), t.steelDark, { pos: [0, 0.06, 0] });
    b.matte.add(rbox(0.88, 0.5, 0.84, 0.06), '#F2B92E', { pos: [0, 0.35, 0] });
    b.matte.add(rbox(0.9, 0.06, 0.86, 0.03), '#C98A12', { pos: [0, 0.62, 0] });
    for (const y of [0.22, 0.3, 0.38, 0.46]) b.matte.add(rbox(0.56, 0.03, 0.03, 0.01), '#2B2F38', { pos: [-0.08, y, 0.43] });
    b.steel.add(cyl(0.07, 0.08, 0.5, 10), t.steel, { pos: [0.3, 0.95, -0.25] });
    b.matte.add(cyl(0.085, 0.085, 0.04, 10), t.steelDark, { pos: [0.3, 1.21, -0.25] });
    b.matte.add(cyl(0.07, 0.07, 0.03, 10), '#D8341C', { pos: [0.32, 0.5, 0.43], rot: [Math.PI / 2, 0, 0] });
    b.lamp.add(sphere(0.03, 8, 6), '#7CFF8A', { pos: [0.32, 0.3, 0.435] });
    rivets(b.steel, 0.58, 0.44, [-0.38, 0.38]);
  },

  [STATION.fuseBox]: (b, t) => {
    // A cabinet carrying a grey breaker panel: a big red lever and a row of switches, so it is a
    // clear target at the far end of the truck. The lever and the shape of the panel carry the
    // meaning, not colour.
    cabinet(b, t, TOPS[STATION.fuseBox]);
    b.steel.add(rbox(0.7, 0.62, 0.12, 0.03), '#C9CFDA', { pos: [0, 1.0, -0.36] });
    b.matte.add(rbox(0.6, 0.52, 0.04, 0.02), '#4A5163', { pos: [0, 1.0, -0.29] });
    for (const x of [-0.2, -0.07, 0.06]) {
      b.steel.add(rbox(0.07, 0.18, 0.04, 0.01), '#EEF1F6', { pos: [x, 1.12, -0.26] });
    }
    b.matte.add(rbox(0.1, 0.34, 0.06, 0.02), '#D8341C', { pos: [0.2, 0.98, -0.25], rot: [0.35, 0, 0] });
    b.matte.add(cyl(0.07, 0.07, 0.05, 10), '#2B2F38', { pos: [0.2, 0.84, -0.26], rot: [Math.PI / 2, 0, 0] });
    b.lamp.add(sphere(0.035, 8, 6), '#FF5A3C', { pos: [-0.2, 0.86, -0.25] });
    b.lamp.add(sphere(0.035, 8, 6), '#FFB02E', { pos: [-0.08, 0.86, -0.25] });
    // A zig-zag bolt plate on the front of the cabinet.
    b.matte.add(rbox(0.1, 0.22, 0.02, 0.008), '#FFD23F', { pos: [0, 0.3, 0.46], rot: [0, 0, 0.35] });
  },

  [STATION.sauce]: (b, t) => {
    cabinet(b, t, TOPS[STATION.sauce]);
    // A bar of squeeze bottles standing on the counter's back edge, with a drip tray in front.
    const bottles = [['#E2362B', -0.28], ['#F2B92E', 0], ['#4FA844', 0.28]] as const;
    for (const [color, x] of bottles) {
      b.matte.add(cyl(0.1, 0.12, 0.3, 10), color, { pos: [x, 0.7, -0.26] });
      b.matte.add(cyl(0.035, 0.1, 0.08, 10), '#FFFFFF', { pos: [x, 0.89, -0.26] });
      b.matte.add(cyl(0.012, 0.025, 0.07, 6), '#FFFFFF', { pos: [x, 0.95, -0.26] });
      b.matte.add(rbox(0.12, 0.08, 0.012, 0.004), '#FFFFFF', { pos: [x, 0.7, -0.14] });
    }
    b.steel.add(rbox(0.86, 0.025, 0.14, 0.01), t.steelDark, { pos: [0, 0.57, -0.26] });
    b.steel.add(rbox(0.5, 0.02, 0.16, 0.008), t.steel, { pos: [0, 0.565, 0.28] });
  },

  [STATION.tap]: (b, t) => {
    cabinet(b, t, TOPS[STATION.tap]);
    // A drinks tower at the back: steel column, a lemonade tank on top and a spout over the cup.
    b.steel.add(rbox(0.7, 0.5, 0.22, 0.04), t.steel, { pos: [0, 0.8, -0.32] });
    b.matte.add(cyl(0.2, 0.2, 0.3, 14), '#FFE14D', { pos: [0, 1.2, -0.32] });
    b.matte.add(cyl(0.21, 0.21, 0.04, 14), '#FFFFFF', { pos: [0, 1.37, -0.32] });
    b.matte.add(rbox(0.5, 0.16, 0.03, 0.012), '#FFFFFF', { pos: [0, 0.82, -0.2] });
    b.matte.add(rbox(0.4, 0.07, 0.032, 0.012), '#4FB3E8', { pos: [0, 0.82, -0.19] });
    b.steel.add(cyl(0.04, 0.04, 0.3, 8), '#D8DEE8', { pos: [0, 0.74, -0.12], rot: [Math.PI / 2, 0, 0] });
    b.steel.add(cyl(0.03, 0.03, 0.08, 8), '#D8DEE8', { pos: [0, 0.7, 0.02] });
    for (const [x, c] of [[-0.2, '#E8432E'], [0.2, '#4FA844']] as const) {
      b.matte.add(cyl(0.025, 0.025, 0.12, 8), c, { pos: [x, 0.95, -0.2] });
      b.matte.add(sphere(0.045, 8, 6), c, { pos: [x, 1.02, -0.2] });
    }
    // A lemon on the shelf and a grated drip tray in front of the cup spot.
    b.matte.add(sphere(0.07, 8, 6), '#FFE14D', { pos: [0.3, 1.0, 0.0], scale: [1.3, 1, 1] });
    b.steel.add(rbox(0.5, 0.02, 0.2, 0.008), t.steelDark, { pos: [0, 0.565, 0.28] });
  },

  [STATION.blender]: (b, t) => {
    cabinet(b, t, TOPS[STATION.blender]);
    // A motor base with a dial, a tall jug and a lid, set towards the back so shakes fit in front.
    b.matte.add(rbox(0.5, 0.2, 0.42, 0.05), '#E8432E', { pos: [0, 0.65, -0.24] });
    b.matte.add(cyl(0.045, 0.05, 0.04, 10), '#FFFFFF', { pos: [0, 0.65, -0.02], rot: [Math.PI / 2, 0, 0] });
    b.lamp.add(sphere(0.022, 8, 6), '#7CFF8A', { pos: [0.15, 0.68, -0.02] });
    b.steel.add(cyl(0.2, 0.15, 0.5, 12), '#DDF1FA', { pos: [0, 1.0, -0.24] });
    b.matte.add(cyl(0.14, 0.14, 0.04, 12), '#FFFFFF', { pos: [0, 1.0, -0.24] });
    b.matte.add(cyl(0.2, 0.2, 0.06, 12), '#E8432E', { pos: [0, 1.28, -0.24] });
    b.matte.add(sphere(0.045, 8, 6), '#FFFFFF', { pos: [0, 1.34, -0.24] });
    b.steel.add(rbox(0.04, 0.3, 0.05, 0.015), '#D8DEE8', { pos: [0.24, 1.0, -0.24] });
  },

  [STATION.crate]: (b, t) => {
    // Pallet base, four corner posts, two rows of slats per side, dark inside showing through.
    b.wood.add(rbox(0.92, 0.08, 0.92, 0.02), t.woodDark, { pos: [0, 0.04, 0] });
    b.matte.add(rbox(0.8, 0.46, 0.8, 0.02), '#7A4A22', { pos: [0, 0.33, 0] });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      b.wood.add(rbox(0.09, 0.54, 0.09, 0.02), t.woodDark, { pos: [x * 0.415, 0.35, z * 0.415] });
    }
    for (const y of [0.22, 0.48]) {
      for (const s of [-1, 1]) {
        b.wood.add(rbox(0.86, 0.17, 0.05, 0.02), t.wood, { pos: [0, y, s * 0.43] });
        b.wood.add(rbox(0.05, 0.17, 0.86, 0.02), t.wood, { pos: [s * 0.43, y, 0] });
      }
    }
    // Rope handles on the sides and a white label plate on the front.
    for (const s of [-1, 1]) b.matte.add(rbox(0.03, 0.04, 0.22, 0.012), '#F4E3B5', { pos: [s * 0.46, 0.36, 0] });
    b.matte.add(rbox(0.34, 0.14, 0.03, 0.02), '#FFFFFF', { pos: [0, 0.33, 0.45] });
    b.matte.add(rbox(0.3, 0.04, 0.032, 0.01), t.accent, { pos: [0, 0.37, 0.463] });
    // A picture label (stamped dots, no lettering) and nail heads on every slat.
    for (const x of [-0.07, 0, 0.07]) b.matte.add(cyl(0.022, 0.022, 0.012, 8), t.cabinet, { pos: [x, 0.3, 0.468], rot: [Math.PI / 2, 0, 0] });
    for (const y of [0.22, 0.48]) rivets(b.steel, y, 0.458, [-0.35, 0.35]);
    // Straw poking over the rim.
    for (let i = 0; i < 10; i++) {
      const x = -0.33 + (i % 5) * 0.165;
      const z = i < 5 ? -0.34 : 0.34;
      b.matte.add(rbox(0.13, 0.012, 0.022, 0.004), i % 2 ? '#F4DC8A' : '#E5C25E', { pos: [x, 0.575, z], rot: [0, (i * 1.3) % 3, 0.2] });
    }
  },

  [STATION.plateRack]: (b, t) => plateRack(b, t, FULL_RACK),

  [STATION.sink]: (b, t) => sink(b, t, 0),

  [STATION.hatch]: (b, t) => {
    // Truck-painted cabinet under a wooden pass ledge with a trim-colored front band.
    b.matte.add(rbox(0.96, 0.52, 0.9, 0.03), t.body, { pos: [0, 0.26, 0] });
    b.wood.add(rbox(1.0, 0.07, 1.0, 0.02), t.wood, { pos: [0, 0.585, 0] });
    b.wood.add(rbox(1.0, 0.03, 1.0, 0.015), t.woodDark, { pos: [0, 0.545, 0] });
    b.matte.add(rbox(1.0, 0.06, 0.04, 0.015), t.trim, { pos: [0, 0.48, 0.46] });
    b.matte.add(rbox(1.0, 0.06, 0.04, 0.015), t.trim, { pos: [0, 0.48, -0.46] });
    // Ticket rail along the back with two order slips hanging from it.
    b.steel.add(rbox(0.9, 0.025, 0.025, 0.01), t.steel, { pos: [0, 0.9, -0.42] });
    for (const x of [-0.25, 0.2]) b.matte.add(rbox(0.12, 0.14, 0.012, 0.006), '#FFFFFF', { pos: [x, 0.82, -0.41] });
    // Service bell and rivets along the front band.
    b.steel.add(cyl(0.08, 0.085, 0.015, 12), t.steelDark, { pos: [0.36, 0.628, 0.3] });
    b.steel.add(sphere(0.065, 12, 6), BRASS, { pos: [0.36, 0.635, 0.3], scale: [1, 0.75, 1] });
    b.steel.add(sphere(0.018, 6, 5), BRASS, { pos: [0.36, 0.695, 0.3] });
    rivets(b.steel, 0.48, 0.485, [-0.4, -0.2, 0, 0.2, 0.4]);
    // Chunky tip jar on the ledge corner.
    b.matte.add(cyl(0.06, 0.06, 0.1, 8), '#CDEFFF', { pos: [-0.36, 0.67, -0.34] });
    b.matte.add(cyl(0.062, 0.062, 0.02, 8), t.accent, { pos: [-0.36, 0.73, -0.34] });
  },

  [STATION.trash]: (b, t) => {
    b.matte.add(cyl(0.36, 0.3, 0.6, 18), STATION_COLOR.trash, { pos: [0, 0.31, 0] });
    b.matte.add(cyl(0.345, 0.335, 0.05, 18), '#4E8A63', { pos: [0, 0.42, 0] });
    b.matte.add(ring(0.355, 0.035, 22), '#2C5039', { pos: [0, 0.64, 0] });
    b.matte.add(cyl(0.33, 0.33, 0.02, 18), '#0E1A12', { pos: [0, 0.67, 0] });
    b.matte.add(cyl(0.31, 0.31, 0.03, 18), t.steelDark, { pos: [0, 0.015, 0] });
    b.steel.add(rbox(0.16, 0.03, 0.12, 0.01), t.steel, { pos: [0, 0.03, 0.36] });
    // Lid propped open at the back, a bulging bag and a yellow stripe band.
    b.matte.add(cyl(0.36, 0.36, 0.04, 18), '#2E6A49', { pos: [0, 0.82, -0.3], rot: [1.25, 0, 0] });
    b.matte.add(sphere(0.2, 10, 8), '#F4F1E8', { pos: [0.02, 0.68, 0.02], scale: [1, 0.55, 1] });
    b.matte.add(sphere(0.07, 8, 6), '#F4F1E8', { pos: [0.06, 0.8, 0.0] });
    b.matte.add(rbox(0.5, 0.05, 0.04, 0.02), '#FFD23F', { pos: [0, 0.3, 0.33] });
    // Pressed ribs around the bin.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      b.matte.add(rbox(0.03, 0.4, 0.03, 0.01), '#2E6A49', { pos: [Math.sin(a) * 0.325, 0.3, Math.cos(a) * 0.325], rot: [0, a, 0] });
    }
  },

  // A tall red cylinder on a steel plinth, with a black hose, a nozzle and a white band: reads as
  // "fire" by its shape and its tall silhouette, not by its colour alone.
  [STATION.extinguisher]: (b, t) => {
    b.steel.add(rbox(0.8, 0.12, 0.8, 0.03), t.steelDark, { pos: [0, 0.06, 0] });
    b.matte.add(cyl(0.2, 0.2, 0.62, 16), '#D7263D', { pos: [0, 0.43, 0] });
    b.matte.add(sphere(0.2, 12, 8), '#D7263D', { pos: [0, 0.74, 0], scale: [1, 0.7, 1] });
    b.matte.add(cyl(0.205, 0.205, 0.1, 16), '#FFFFFF', { pos: [0, 0.5, 0] });
    b.steel.add(cyl(0.05, 0.05, 0.1, 10), t.steel, { pos: [0, 0.92, 0] });
    b.steel.add(rbox(0.16, 0.04, 0.05, 0.015), t.steel, { pos: [0.06, 0.98, 0] });
    b.matte.add(rbox(0.04, 0.5, 0.04, 0.015), '#1B1B1F', { pos: [0.24, 0.55, 0.05], rot: [0, 0, -0.25] });
    b.matte.add(rbox(0.12, 0.05, 0.05, 0.02), '#1B1B1F', { pos: [0.3, 0.3, 0.05] });
    // Wall sign: a warning triangle's worth of yellow plate behind it.
    b.matte.add(rbox(0.5, 0.05, 0.04, 0.015), '#FFD23F', { pos: [0, 0.2, -0.3] });
  },
};

/**
 * Anything without a model yet: a plain beveled block in the theme's steel, so a new station
 * kind is visible (and obviously unfinished) instead of missing.
 * @param b - builders
 * @param t - theme
 */
function fallback(b: Builders, t: Theme): void {
  b.matte.add(rbox(0.94, 0.62, 0.94, 0.05), t.steelDark, { pos: [0, 0.31, 0] });
}

const modelCache = new WeakMap<Theme, Map<string, StationModel>>();

/**
 * Get the model for a station kind under a theme, building it on first use.
 * @param kind - station kind
 * @param theme - active theme
 * @param plates - plate racks only: how many plates to draw in the stacks (default: a full rack)
 * @returns cached model
 */
export function stationModel(kind: string, theme: Theme, plates?: number): StationModel {
  let byKind = modelCache.get(theme);
  if (!byKind) {
    byKind = new Map();
    modelCache.set(theme, byKind);
  }
  // Racks are cached per plate count, so changing the count swaps geometry and nothing else.
  const shown =
    (kind === STATION.plateRack || kind === STATION.sink) && plates !== undefined
      ? Math.max(0, Math.min(kind === STATION.sink ? MAX_DIRTY_PLATES : MAX_RACK_PLATES, plates))
      : undefined;
  const key = shown === undefined ? kind : `${kind}#${shown}`;
  let model = byKind.get(key);
  if (!model) {
    const b: Builders = { matte: new ModelBuilder(), steel: new ModelBuilder(), wood: new ModelBuilder(), lamp: new ModelBuilder() };
    const builder =
      shown !== undefined
        ? (bb: Builders, t: Theme) => (kind === STATION.sink ? sink(bb, t, shown) : plateRack(bb, t, shown))
        : Object.hasOwn(BUILDERS, kind) ? BUILDERS[kind as StationKind] : undefined;
    let heat: StationModel['heat'];
    if (builder) heat = builder(b, theme);
    else fallback(b, theme);
    const parts: StationModel['parts'] = {};
    const ao = { floor: 0, reach: stationTop(kind), strength: 0.34, tint: theme.shadowTint };
    for (const slot of MAT_KEYS) if (!b[slot].empty) parts[slot] = shade(b[slot].build(), ao);
    model = { parts, heat, lamp: b.lamp.empty ? undefined : b.lamp.build() };
    byKind.set(key, model);
  }
  return model;
}

/**
 * Place one instance per station of a kind.
 * @param mesh - instanced mesh
 * @param defs - stations of that kind
 */
function placeInstances(mesh: THREE.InstancedMesh, defs: readonly StationDef[]): void {
  const m = new THREE.Matrix4();
  defs.forEach((d, i) => mesh.setMatrixAt(i, m.makeTranslation(d.pos.x, 0, d.pos.y)));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

/**
 * One material slot of one station kind, drawn for every station of that kind at once.
 * @param props.geometry - merged geometry
 * @param props.material - shared material
 * @param props.defs - stations of that kind
 */
function KindPart({ geometry, material, defs }: { geometry: THREE.BufferGeometry; material: THREE.Material; defs: readonly StationDef[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (ref.current) placeInstances(ref.current, defs);
  }, [defs]);
  return <instancedMesh ref={ref} args={[geometry, material, defs.length]} castShadow receiveShadow raycast={() => null} />;
}

/**
 * Every plate rack of the level. The racks share one pool, so they all show the same stack: its
 * height is the number of plates left (shape, not colour). When the count changes the parts are
 * rebuilt from a cached geometry for that count; the number of meshes, and so draw calls, stays the
 * same. Display only: it reads the pool, it never changes it.
 * @param props.defs - the rack stations
 * @param props.host - running game
 * @param props.theme - active theme
 */
function RackKind({ defs, host, theme }: { defs: readonly StationDef[]; host: GameHost; theme: Theme }) {
  // A state from an older server may not carry the pool: draw the full rack then.
  const read = (): number => (typeof host.state.plates === 'number' ? host.state.plates : FULL_RACK);
  const [count, setCount] = useState(read);
  useFrame(() => {
    const now = read();
    if (now !== count) setCount(now);
  });
  const model = stationModel(STATION.plateRack, theme, count);
  return (
    <group>
      {(Object.keys(model.parts) as MatKey[]).map((slot) => (
        <KindPart key={`${slot}-${count}`} geometry={model.parts[slot]!} material={MATERIALS[slot]} defs={defs} />
      ))}
    </group>
  );
}

/**
 * Every sink of the level. They share one dirty pile (the level's count), drawn as a leaning stack
 * of stained plates whose height is the count. Display only: it reads the count.
 * @param props.defs - the sink stations
 * @param props.host - running game
 * @param props.theme - active theme
 */
function SinkKind({ defs, host, theme }: { defs: readonly StationDef[]; host: GameHost; theme: Theme }) {
  const read = (): number => host.state.dirty ?? 0;
  const [count, setCount] = useState(read);
  useFrame(() => {
    const now = read();
    if (now !== count) setCount(now);
  });
  const model = stationModel(STATION.sink, theme, count);
  return (
    <group>
      {(Object.keys(model.parts) as MatKey[]).map((slot) => (
        <KindPart key={`${slot}-${count}`} geometry={model.parts[slot]!} material={MATERIALS[slot]} defs={defs} />
      ))}
    </group>
  );
}

const HOT: Record<HeatKind, THREE.Color> = { [HEAT.grill]: new THREE.Color(STATION_COLOR.heatHot), [HEAT.oil]: new THREE.Color(STATION_COLOR.oilHot) };
const IDLE: Record<HeatKind, THREE.Color> = { [HEAT.grill]: new THREE.Color(STATION_COLOR.heatIdle), [HEAT.oil]: new THREE.Color(STATION_COLOR.oilIdle) };
const tmpHeat = new THREE.Color();

/**
 * The hot surface of every grill or fryer: dim when empty, bright (and gently pulsing unless the
 * player prefers reduced motion) while something is on it. Display only: it reads state, it
 * never decides anything.
 * @param props.geometry - hot surface geometry
 * @param props.kind - grill plate or fryer oil
 * @param props.defs - stations of that kind
 * @param props.host - running game
 */
function KindHeat({ geometry, kind, defs, host }: { geometry: THREE.BufferGeometry; kind: HeatKind; defs: readonly StationDef[]; host: GameHost }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const reduced = usePrefersReducedMotion();
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    placeInstances(mesh, defs);
    // instanceColor must exist before the first render, or the shader compiles without it.
    defs.forEach((_, i) => mesh.setColorAt(i, IDLE[kind]));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [defs, kind]);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    defs.forEach((d, i) => {
      const busy = !!host.state.stations[d.id]?.thing;
      if (busy) {
        const pulse = reduced ? 1 : 0.85 + 0.15 * Math.sin(clock.elapsedTime * 6 + i);
        tmpHeat.copy(HOT[kind]).multiplyScalar(pulse);
      } else tmpHeat.copy(IDLE[kind]);
      mesh.setColorAt(i, tmpHeat);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geometry, glowMat, defs.length]} raycast={() => null} />;
}

const PUFFS_PER_STATION = 3;
const puffGeometry = new THREE.IcosahedronGeometry(1, 1);
const STEAM = new THREE.Color('#FFFFFF');
const SMOKE = new THREE.Color('#2A2A30');
const tmpMatrix = new THREE.Matrix4();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();

/**
 * Steam over every busy grill or fryer, turning into dark smoke once the food has burnt. Puffs
 * are a shape signal as well as a color one: rising round puffs mean "cooking"; smoke puffs are
 * bigger. With reduced motion the puffs hold still instead of rising.
 * @param props.defs - all heat stations
 * @param props.host - running game
 */
function HeatPuffs({ defs, host }: { defs: readonly StationDef[]; host: GameHost }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const reduced = usePrefersReducedMotion();
  const count = defs.length * PUFFS_PER_STATION;
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, tmpMatrix.makeScale(0, 0, 0));
      mesh.setColorAt(i, STEAM);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [count]);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    defs.forEach((d, s) => {
      const thing = host.state.stations[d.id]?.thing;
      const burnt = thing?.kind === THING.ingredient && thing.item.cook === COOK.burnt;
      const top = stationTop(d.kind);
      for (let p = 0; p < PUFFS_PER_STATION; p++) {
        const i = s * PUFFS_PER_STATION + p;
        if (!thing) {
          mesh.setMatrixAt(i, tmpMatrix.makeScale(0, 0, 0));
          continue;
        }
        // Each puff loops 0 -> 1: rises, swells, then shrinks away. Offsets stagger the three.
        const phase = reduced ? 0.35 + p * 0.2 : (clock.elapsedTime * 0.7 + p / PUFFS_PER_STATION + s * 0.37) % 1;
        const size = (burnt ? 0.13 : 0.08) * Math.sin(phase * Math.PI);
        tmpPos.set(d.pos.x + Math.sin(phase * 5 + p * 2) * 0.12, top + 0.25 + phase * 0.7, d.pos.y + (p - 1) * 0.12);
        mesh.setMatrixAt(i, tmpMatrix.compose(tmpPos, tmpQuat, tmpScale.setScalar(size)));
        mesh.setColorAt(i, burnt ? SMOKE : STEAM);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  if (count === 0) return null;
  return <instancedMesh ref={ref} args={[puffGeometry, puffMat, count]} frustumCulled={false} raycast={() => null} />;
}

/**
 * Every station body in the level, instanced by kind, plus heat glow and steam.
 * @param props.level - level whose stations to draw
 * @param props.host - running game (read only, for heat and steam)
 * @param props.theme - active theme
 */
export function StationModels({ level, host, theme }: { level: LevelDef; host: GameHost; theme: Theme }) {
  const groups = useMemo(() => {
    const byKind = new Map<string, StationDef[]>();
    for (const s of level.stations) {
      const list = byKind.get(s.kind) ?? [];
      list.push(s);
      byKind.set(s.kind, list);
    }
    return [...byKind.entries()];
  }, [level]);
  const heatDefs = useMemo(() => level.stations.filter((s) => stationModel(s.kind, theme).heat), [level, theme]);
  // Every station's unlit accents in one mesh.
  const lamps = useMemo(() => {
    const b = new ModelBuilder();
    for (const s of level.stations) {
      const lamp = stationModel(s.kind, theme).lamp;
      if (lamp) b.addBaked(lamp, { pos: [s.pos.x, 0, s.pos.y] });
    }
    return b.empty ? null : b.build();
  }, [level, theme]);
  return (
    <group>
      {lamps && <mesh geometry={lamps} material={lampMat} raycast={() => null} />}
      {groups.map(([kind, defs]) => {
        if (kind === STATION.plateRack) return <RackKind key={kind} defs={defs} host={host} theme={theme} />;
        if (kind === STATION.sink) return <SinkKind key={kind} defs={defs} host={host} theme={theme} />;
        const model = stationModel(kind, theme);
        return (
          <group key={kind}>
            {(Object.keys(model.parts) as MatKey[]).map((slot) => (
              <KindPart key={slot} geometry={model.parts[slot]!} material={MATERIALS[slot]} defs={defs} />
            ))}
            {model.heat && <KindHeat geometry={model.heat.geometry} kind={model.heat.kind} defs={defs} host={host} />}
          </group>
        );
      })}
      <HeatPuffs defs={heatDefs} host={host} />
    </group>
  );
}
