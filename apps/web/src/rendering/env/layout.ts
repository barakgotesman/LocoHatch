import { STATION } from '../ids';
import type { LevelDef } from '@loco/shared';

/**
 * Where things sit around a truck of a given size, in world units (tile (x, y) is at world
 * (x, 0, y), the hatch row is z = 0 and the camera looks from +z). Shared by the scenery
 * builders and the ambient life, so props, pedestrians and traffic always agree on the street.
 */
export interface EnvLayout {
  /** Truck shell bounds (interior side walls and back/cab walls). */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Centre x of the truck. */
  cx: number;
  /** z of the curb: pavement is behind it (smaller z), road beside the truck. */
  curbZ: number;
  /** z of the line where buildings, stalls and tree rows stand behind the queue lane. */
  frontZ: number;
  /** x of the parking / bike lane beside the truck, left and right. */
  bayL: number;
  bayR: number;
  /** x of the travelling lane, left and right. */
  laneL: number;
  laneR: number;
  /** z of the two pavement walking lanes (behind the customer queue at z = -2.3). */
  walkZ: [number, number];
  /** x extent of the hatch window and the queue lane in front of it. */
  hatchMin: number;
  hatchMax: number;
}

/**
 * Compute the street layout for a level.
 * @param level - level whose truck size and hatch row decide the layout
 * @returns positions shared by scenery and ambient life
 */
export function envLayout(level: LevelDef): EnvLayout {
  const x0 = -0.95;
  const x1 = level.cols - 0.05;
  const z0 = -0.75;
  const z1 = level.rows - 0.25;
  const hx = level.stations.filter((s) => s.kind === STATION.hatch).map((s) => s.pos.x);
  return {
    x0,
    x1,
    z0,
    z1,
    cx: (x0 + x1) / 2,
    curbZ: z0 - 0.45,
    frontZ: -4,
    bayL: x0 - 1.7,
    bayR: x1 + 1.7,
    laneL: x0 - 4.4,
    laneR: x1 + 4.4,
    walkZ: [-3.2, -3.7],
    hatchMin: hx.length ? Math.min(...hx) : 2,
    hatchMax: hx.length ? Math.max(...hx) : 4,
  };
}
