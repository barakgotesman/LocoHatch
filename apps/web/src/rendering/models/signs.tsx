import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { LevelDef } from '@loco/shared';
import { STATION, isHeatStation } from '../ids';
import { matteMat } from '../materials';
import { ModelBuilder, cyl } from './build';

/**
 * Modelled station signs: a round badge with a raised emblem that floats over a station so the
 * truck reads without any text. Every emblem has its own silhouette, so no sign relies on color.
 * All signs of a level are merged into one geometry, so they cost a single draw call.
 */

/** Tilt that turns a badge's face toward the game camera (90 degrees minus its elevation). */
const SIGN_TILT = (24 * Math.PI) / 180;
/** Height of a sign above the floor: higher over heat stations, to clear the cook bar. */
const SIGN_Y = 1.15;
const HEAT_SIGN_Y = 1.45;
/** Badge size, and how far behind the station centre it floats so food underneath stays visible. */
const SIGN_SCALE = 0.85;
const SIGN_BACK = 0.2;
/** Height of the badge face, where emblems start. */
const FACE = 0.035;

const RIM = '#1D2B4F';
const CREAM = '#FFF6E2';
const RED = '#D8392F';
const ORANGE = '#F26B1D';
const YELLOW = '#FFC531';
const STEEL = '#8A96AA';
const TEAL = '#1F8A91';
const GREEN = '#3F7D57';

/** A flat outline as [x, y] pairs; +y points up on screen. */
type Outline = readonly (readonly [number, number])[];

/**
 * Raise a flat outline off the badge face.
 * @param b - builder
 * @param points - outline, +y up on screen
 * @param color - fill color
 * @param layer - 0 sits on the face, higher layers sit on top of lower ones
 */
function relief(b: ModelBuilder, points: Outline, color: string, layer = 0): void {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false, curveSegments: 6 });
  geometry.rotateX(-Math.PI / 2);
  b.add(geometry, color, { pos: [0, FACE + layer * 0.014, 0] });
}

/**
 * Outline of an upright rectangle.
 * @param cx - centre x
 * @param cy - centre y
 * @param w - width
 * @param h - height
 * @returns four corners
 */
function rect(cx: number, cy: number, w: number, h: number): Outline {
  return [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]];
}

/**
 * Outline of a disc, or of its upper half.
 * @param cx - centre x
 * @param cy - centre y
 * @param r - radius
 * @param half - keep only the upper half
 * @returns points around the arc
 */
function round(cx: number, cy: number, r: number, half = false): Outline {
  const n = half ? 10 : 18;
  const arc = half ? Math.PI : Math.PI * 2;
  return Array.from({ length: half ? n + 1 : n }, (_, i) => [cx + Math.cos((i / n) * arc) * r, cy + Math.sin((i / n) * arc) * r] as const);
}

/** Emblem builders keyed by station kind. Kinds without one (crate, counter) get no sign. */
const EMBLEMS: Partial<Record<string, (b: ModelBuilder) => void>> = {
  // Service bell: dome, base bar and push button.
  [STATION.hatch]: (b) => {
    relief(b, round(0, -0.05, 0.17, true), ORANGE);
    relief(b, rect(0, -0.085, 0.42, 0.055), RIM);
    relief(b, rect(0, 0.135, 0.035, 0.06), RIM);
    relief(b, round(0, 0.175, 0.045), RIM);
    relief(b, rect(-0.085, 0.025, 0.035, 0.08), CREAM, 1);
  },
  // Flame: a tall flickering tongue with a bright core.
  [STATION.grill]: (b) => {
    relief(b, [[0, -0.2], [0.12, -0.16], [0.17, -0.05], [0.14, 0.07], [0.09, 0.02], [0.08, 0.12], [0.01, 0.23], [-0.03, 0.11], [-0.1, 0.07], [-0.09, 0.0], [-0.16, 0.05], [-0.17, -0.07], [-0.11, -0.16]], RED);
    relief(b, [[0, -0.17], [0.08, -0.11], [0.07, -0.01], [0.01, 0.08], [-0.02, -0.01], [-0.08, -0.08], [-0.06, -0.15]], YELLOW, 1);
  },
  // Chef's knife, laid diagonally: pointed blade and a riveted handle.
  [STATION.board]: (b) => {
    relief(b, [[-0.05, -0.07], [0.19, 0.17], [0.2, 0.2], [0.1, 0.2], [-0.11, -0.01]], STEEL);
    relief(b, [[-0.05, -0.05], [-0.09, -0.01], [-0.21, -0.13], [-0.17, -0.19], [-0.13, -0.19]], RED);
    for (const k of [0, 1]) relief(b, round(-0.11 - k * 0.05, -0.08 - k * 0.05, 0.014), CREAM, 1);
  },
  // Fries standing in a carton.
  [STATION.fryer]: (b) => {
    for (const [x, h] of [[-0.11, 0.14], [-0.055, 0.2], [0, 0.17], [0.055, 0.21], [0.11, 0.13]] as const) {
      relief(b, rect(x, h / 2, 0.04, h), YELLOW);
    }
    relief(b, [[-0.1, -0.2], [0.1, -0.2], [0.15, 0.04], [0.06, 0.0], [-0.06, 0.0], [-0.15, 0.04]], RED, 1);
  },
  // A plate seen from above with a fork beside it.
  [STATION.plateRack]: (b) => {
    relief(b, round(0.05, 0, 0.16), TEAL);
    relief(b, round(0.05, 0, 0.12), CREAM, 1);
    relief(b, round(0.05, 0, 0.07), '#CFE3E6', 2);
    relief(b, rect(-0.17, -0.07, 0.03, 0.2), RIM);
    relief(b, rect(-0.17, 0.045, 0.085, 0.035), RIM);
    for (const x of [-0.2, -0.17, -0.14]) relief(b, rect(x, 0.11, 0.018, 0.1), RIM);
  },
  // Lidded bin with ribs.
  [STATION.trash]: (b) => {
    relief(b, [[-0.11, -0.2], [0.11, -0.2], [0.14, 0.07], [-0.14, 0.07]], GREEN);
    relief(b, rect(0, 0.11, 0.34, 0.045), RIM);
    relief(b, rect(0, 0.165, 0.11, 0.05), RIM);
    for (const x of [-0.06, 0, 0.06]) relief(b, rect(x, -0.065, 0.026, 0.18), CREAM, 1);
  },
};

const cache = new Map<string, THREE.BufferGeometry | null>();

/**
 * The badge and emblem for a station kind, facing +y, centred on the origin.
 * @param kind - station kind
 * @returns cached geometry, or null when the kind has no sign
 */
export function signGeometry(kind: string): THREE.BufferGeometry | null {
  let geometry = cache.get(kind);
  if (geometry === undefined) {
    const emblem = EMBLEMS[kind];
    if (emblem) {
      const b = new ModelBuilder();
      b.add(cyl(0.3, 0.3, 0.05, 20), RIM);
      b.add(cyl(0.262, 0.262, 0.02, 20), CREAM, { pos: [0, 0.025, 0] });
      emblem(b);
      geometry = b.build();
    } else geometry = null;
    cache.set(kind, geometry);
  }
  return geometry;
}

/**
 * Every station sign in the level as one mesh. Decoration only: taps pass through.
 * @param props.level - level whose stations get signs
 */
export function StationSigns({ level }: { level: LevelDef }) {
  const geometry = useMemo(() => {
    const b = new ModelBuilder();
    for (const s of level.stations) {
      const sign = signGeometry(s.kind);
      if (sign) b.addBaked(sign, { pos: [s.pos.x, isHeatStation(s.kind) ? HEAT_SIGN_Y : SIGN_Y, s.pos.y - SIGN_BACK], rot: [SIGN_TILT, 0, 0], scale: [SIGN_SCALE, SIGN_SCALE, SIGN_SCALE] });
    }
    return b.empty ? null : b.build();
  }, [level]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry && <mesh geometry={geometry} material={matteMat} raycast={() => null} />;
}
