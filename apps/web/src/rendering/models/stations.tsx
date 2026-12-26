import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { LevelDef, StationDef, StationKind } from '@loco/shared';
import { COOK, STATION, THING } from '../ids';
import type { LocalHost } from '../../features/play/host';
import { MAT_KEYS, MATERIALS, glowMat, puffMat } from '../materials';
import type { MatKey } from '../materials';
import { usePrefersReducedMotion } from '../motion';
import { FOOD, STATION_COLOR } from '../theme';
import type { Theme } from '../theme';
import { ModelBuilder, cyl, lathe, rbox, ring, sphere } from './build';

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
  [STATION.fryer]: 0.62,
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
}

/** One builder per material slot, so a model can mix steel, wood and paint. */
interface Builders {
  matte: ModelBuilder;
  steel: ModelBuilder;
  wood: ModelBuilder;
}

/** Brass for knobs and hinges, and the pale panel tone drawn on cabinet fronts. */
const BRASS = '#F2C14E';
const PANEL = '#FFFFFF';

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
    b.steel.add(sphere(0.025, 8, 6), BRASS, { pos: [0, y, 0.485] });
  }
  // Laminate top: a deep-colored rim slab with a pale cream inset, so every counter is outlined
  // against the floor and food sits on a bright, plain surface.
  b.matte.add(rbox(0.98, 0.075, 0.98, 0.03), t.cabinet, { pos: [0, top - 0.0375, 0] });
  b.matte.add(rbox(0.88, 0.02, 0.88, 0.01), '#FFF6E2', { pos: [0, top - 0.008, 0] });
}

/** Builders keyed by station kind. */
const BUILDERS: Record<StationKind, (b: Builders, t: Theme) => StationModel['heat'] | undefined> = {
  [STATION.counter]: (b, t) => {
    cabinet(b, t, TOPS[STATION.counter]);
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
    b.matte.add(sphere(0.03, 8, 6), '#FFFFFF', { pos: [0.22, 0.32, 0.5] });
    const heat = new ModelBuilder().add(rbox(0.66, 0.02, 0.66, 0.008), '#FFFFFF', { pos: [0, 0.565, 0] }).build();
    return { geometry: heat, kind: HEAT.oil };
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
  },

  [STATION.plateRack]: (b, t) => {
    cabinet(b, t, 0.5);
    // Two stacks of plates held by steel dowels; each plate has a colored rim band, and the
    // plates are part of the model so the rack never costs extra draw calls.
    for (const [x, n] of [[-0.18, 5], [0.2, 3]] as const) {
      for (let i = 0; i < n; i++) {
        b.matte.add(lathe([[0, 0], [0.16, 0], [0.2, 0.02], [0.21, 0.03], [0, 0.03]], 18), FOOD.plate, { pos: [x, 0.5 + i * 0.034, 0] });
        b.matte.add(ring(0.185, 0.012, 18), t.wainscot, { pos: [x, 0.52 + i * 0.034, 0] });
      }
      for (const dz of [-1, 1]) b.steel.add(cyl(0.012, 0.012, 0.26, 6), t.steel, { pos: [x, 0.63, dz * 0.23] });
    }
  },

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
 * @returns cached model
 */
export function stationModel(kind: string, theme: Theme): StationModel {
  let byKind = modelCache.get(theme);
  if (!byKind) {
    byKind = new Map();
    modelCache.set(theme, byKind);
  }
  let model = byKind.get(kind);
  if (!model) {
    const b: Builders = { matte: new ModelBuilder(), steel: new ModelBuilder(), wood: new ModelBuilder() };
    const builder = Object.hasOwn(BUILDERS, kind) ? BUILDERS[kind as StationKind] : undefined;
    let heat: StationModel['heat'];
    if (builder) heat = builder(b, theme);
    else fallback(b, theme);
    const parts: StationModel['parts'] = {};
    for (const key of MAT_KEYS) if (!b[key].empty) parts[key] = b[key].build();
    model = { parts, heat };
    byKind.set(kind, model);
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
function KindHeat({ geometry, kind, defs, host }: { geometry: THREE.BufferGeometry; kind: HeatKind; defs: readonly StationDef[]; host: LocalHost }) {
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
function HeatPuffs({ defs, host }: { defs: readonly StationDef[]; host: LocalHost }) {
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
export function StationModels({ level, host, theme }: { level: LevelDef; host: LocalHost; theme: Theme }) {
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
  return (
    <group>
      {groups.map(([kind, defs]) => {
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
