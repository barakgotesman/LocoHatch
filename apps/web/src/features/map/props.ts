import * as THREE from 'three';
import { cyl, decoRandom, rbox } from '../../rendering/models/build';
import { ModelBuilder, MOTION } from '../../rendering/models/build';
import {
  C,
  bauhaus,
  cypress,
  bench,
  breakwater,
  bush,
  cafeTable,
  car,
  clockTower,
  crates,
  fishingBoat,
  gate,
  lamp,
  lounger,
  paddles,
  palm,
  sailboat,
  spices,
  stall,
  stoneHouse,
  streetTree,
  surfboard,
  towel,
  tower,
  umbrella,
} from '../../rendering/geo/landmarks/mapModels';
import { COAST_LANDMARKS as COAST } from '../../rendering/geo/landmarks/landmarksCoast';
import { LANDMARKS as CITY } from '../../rendering/geo/landmarks/landmarksCity';
import { WHITE_LANDMARKS as WHITE } from '../../rendering/geo/landmarks/landmarksWhite';
import type { PropModel } from '../../rendering/geo/landmarks/mapModels';
import { REGION, STOPS, WATER_Y, heightAt, regionSpans } from './mapLayout';
import type { MapSlot, MapStop } from './mapLayout';
import { PROMENADE_WIDTH, ROAD_LIFT, ROAD_WIDTH, sandEdgeX, shoreX } from './terrain';
import { propShadow } from './mapShadows';

/**
 * Dresses the coast: places the models of mapModels.ts stretch by stretch and bakes them per
 * region into two geometries (solid and glow), so the whole map stays at a handful of draw
 * calls. Placement is seeded, so the city looks the same on every visit.
 */

/** Baked geometry of one region. */
export interface RegionBake {
  solid: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  /** Contact shadow decals of the region's props. */
  shadows: THREE.Matrix4[];
  /** Footprints out on the water (landmarks), so swimmers and boats can keep clear of them. */
  seaTaken: Spot[];
}

/** A taken footprint. */
export interface Spot {
  x: number;
  z: number;
  r: number;
}

/** Where a landmark may stand: paved land, sand or land, or out on the water. */
type Zone = 'land' | 'sand' | 'water';

/** How a one-of-a-kind landmark wants to be placed. */
interface Wish {
  x: number;
  z: number;
  rot?: number;
  scale?: number;
  zone?: Zone;
}

/** Inland edge of what a portrait phone shows. */
const VIEW_EDGE_X = 3.55;

/** Placement state of one region. */
class Region {
  private solid = new ModelBuilder(MOTION);
  private glow = new ModelBuilder(MOTION);
  private placed: Spot[] = [];
  private shadows: THREE.Matrix4[] = [];
  private looks: { x: number; z: number; look: number }[] = [];
  private water: number[] = [];
  private phase = 0;
  readonly rnd: () => number;

  constructor(
    readonly slots: readonly MapSlot[],
    readonly roadPts: readonly THREE.Vector2[],
    /** [near, far] z of the stretch. */
    readonly bounds: [number, number],
    readonly stop: MapStop,
    seed: number,
  ) {
    this.rnd = decoRandom(seed);
  }

  /**
   * A random z inside the stretch.
   * @param margin - kept from both ends
   * @returns z
   */
  z(margin = 0.2): number {
    return this.bounds[1] + margin + this.rnd() * (this.bounds[0] - this.bounds[1] - margin * 2);
  }

  /**
   * Pick from a list with the region's random sequence.
   * @param list - options
   * @returns one option
   */
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rnd() * list.length) % list.length]!;
  }

  /**
   * Place a model without any check.
   * @param m - model
   * @param x - x
   * @param y - base height
   * @param z - z
   * @param rotY - rotation around y
   * @param scale - uniform scale
   */
  put(m: PropModel, x: number, y: number, z: number, rotY = 0, scale = 1): void {
    const mat = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), new THREE.Vector3(scale, scale, scale));
    // Phase from position, so neighbours drift out of step.
    this.phase += 1.7;
    const ph = x * 1.3 + z * 0.7 + this.phase;
    this.solid.place(m.solid, mat, ph);
    if (m.glow) this.glow.place(m.glow, mat, ph);
    // Things afloat cast nothing on the water.
    const shadow = y > WATER_Y ? propShadow(m.solid, x, y, z, rotY, scale) : null;
    if (shadow) this.shadows.push(shadow);
  }

  /**
   * Whether a footprint is clear of the road, the level tokens and other props.
   * @param x - x
   * @param z - z
   * @param r - footprint radius
   * @returns true if free
   */
  free(x: number, z: number, r: number): boolean {
    if (z > this.bounds[0] || z < this.bounds[1]) return false;
    const road = ROAD_WIDTH / 2 + 0.18 + r;
    for (const p of this.roadPts) if ((p.x - x) ** 2 + (p.y - z) ** 2 < road * road) return false;
    // Tokens and their star arcs need breathing room.
    for (const s of this.slots) if ((s.pos.x - x) ** 2 + (s.pos.z + 0.25 - z) ** 2 < (1.05 + r) ** 2) return false;
    for (const p of this.placed) if ((p.x - x) ** 2 + (p.z - z) ** 2 < (p.r + r) ** 2) return false;
    return true;
  }

  /**
   * Reserve a footprint.
   * @param x - x
   * @param z - z
   * @param r - radius
   */
  take(x: number, z: number, r: number): void {
    this.placed.push({ x, z, r });
  }

  /**
   * Place on the ground if the footprint is free.
   * @param m - model
   * @param r - footprint radius
   * @param x - x
   * @param z - z
   * @param rotY - rotation
   * @param scale - uniform scale
   * @returns true if placed
   */
  add(m: PropModel, r: number, x: number, z: number, rotY = 0, scale = 1): boolean {
    if (!this.free(x, z, r * scale)) return false;
    this.take(x, z, r * scale);
    this.put(m, x, heightAt(this.slots, z), z, rotY, scale);
    return true;
  }

  /**
   * Try random spots in an x band until a number of props fit.
   * @param count - props wanted
   * @param r - footprint radius
   * @param x0 - band start
   * @param x1 - band end
   * @param models - options
   * @param spin - random rotation range in radians
   */
  scatter(count: number, r: number, x0: number, x1: number, models: readonly PropModel[], spin = 0): void {
    let done = 0;
    for (let i = 0; i < count * 12 && done < count; i++) {
      const x = x0 + this.rnd() * (x1 - x0);
      if (this.add(this.pick(models), r, x, this.z(), (this.rnd() - 0.5) * spin)) done++;
    }
  }

  /**
   * Choose a look (a color, mostly) that no fill building nearby already has, and record it.
   * @param x - x
   * @param z - z
   * @param count - looks available
   * @returns look index
   */
  look(x: number, z: number, count: number): number {
    const near = new Set(this.looks.filter((l) => (l.x - x) ** 2 + (l.z - z) ** 2 < 3.2).map((l) => l.look));
    const all = Array.from({ length: count }, (_, i) => i);
    const open = all.filter((i) => !near.has(i));
    const look = this.pick(open.length ? open : all);
    this.looks.push({ x, z, look });
    return look;
  }

  /**
   * Place a building made for its spot, so that it differs from its neighbours.
   * @param make - builds the model for a look index
   * @param looks - looks available
   * @param r - footprint radius
   * @param x - x
   * @param z - z
   * @param rotY - rotation
   * @returns true if placed
   */
  fill(make: (look: number) => PropModel, looks: number, r: number, x: number, z: number, rotY = 0): boolean {
    if (!this.free(x, z, r)) return false;
    this.take(x, z, r);
    this.put(make(this.look(x, z, looks)), x, heightAt(this.slots, z), z, rotY, 0.9 + this.rnd() * 0.2);
    return true;
  }

  /**
   * Fill random spots in an x band with varied buildings.
   * @param count - buildings wanted
   * @param r - footprint radius
   * @param x0 - band start
   * @param x1 - band end
   * @param make - builds the model for a look index
   * @param looks - looks available
   * @param spin - random rotation range in radians
   */
  fillScatter(count: number, r: number, x0: number, x1: number, make: (look: number) => PropModel, looks: number, spin = 0): void {
    let done = 0;
    for (let i = 0; i < count * 12 && done < count; i++) {
      const x = x0 + this.rnd() * (x1 - x0);
      if (this.fill(make, looks, r, x, this.z(), (this.rnd() - 0.5) * spin)) done++;
    }
  }

  /**
   * Place a one-of-a-kind landmark at the free spot nearest its wished position, keeping it clear
   * of the road, of other props and from standing in front of a level token. Water landmarks go
   * exactly where asked, with their inland end that far from the shore line.
   * @param m - model
   * @param wish - wished position; for water, x is relative to the shore
   * @returns true if placed
   */
  landmark(m: PropModel, { x, z, rot = 0, scale = 1, zone = 'land' }: Wish): boolean {
    m.solid.computeBoundingBox();
    const turn = new THREE.Matrix4().makeRotationY(rot).multiply(new THREE.Matrix4().makeScale(scale, scale, scale));
    const box = m.solid.boundingBox!.clone().applyMatrix4(turn);
    if (zone === 'water') {
      const cx = shoreX(z) + x - box.max.x;
      this.takeBox(cx + box.min.x, cx + box.max.x, z + box.min.z, z + box.max.z);
      this.water.push(z);
      this.put(m, cx, WATER_Y, z, rot, scale);
      return true;
    }
    for (let d = 0; d <= 3; d += 0.15) {
      for (let k = 0; k < (d ? 20 : 1); k++) {
        const a = (k / 20) * Math.PI * 2;
        const cx = x + Math.cos(a) * d;
        const cz = z + Math.sin(a) * d;
        const [x0, x1, z0, z1] = [cx + box.min.x, cx + box.max.x, cz + box.min.z, cz + box.max.z];
        if (!this.fits(x0, x1, z0, z1, box.max.y, cz, zone)) continue;
        this.takeBox(x0, x1, z0, z1);
        // The old town climbs inland, so landmarks there stand on their own stone terrace.
        const rise = this.stop.region === REGION.festival ? Math.max(0, cx - 1.6) * 0.26 : 0;
        const h = heightAt(this.slots, cz);
        if (rise > 0) this.solid.add(rbox(x1 - x0, rise, z1 - z0, 0.02), C.stoneDark, { pos: [(x0 + x1) / 2, h + rise / 2, (z0 + z1) / 2] });
        this.put(m, cx, h + rise, cz, rot, scale);
        return true;
      }
    }
    return false;
  }

  /**
   * Whether a landmark's rectangle is a good spot.
   * @param x0 - left
   * @param x1 - right
   * @param z0 - back
   * @param z1 - front
   * @param h - height
   * @param z - centre z
   * @param zone - ground allowed
   * @returns true if it fits
   */
  private fits(x0: number, x1: number, z0: number, z1: number, h: number, z: number, zone: Zone): boolean {
    if (z > this.bounds[0] - 0.1 || z < this.bounds[1] + 0.1 || x1 > VIEW_EDGE_X) return false;
    const west = zone === 'land' ? sandEdgeX(this.slots, z) + PROMENADE_WIDTH - 0.1 : shoreX(z) + 0.15;
    if (x0 < west) return false;
    /** Distance from a point to the rectangle. */
    const gap = (px: number, pz: number): number => Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(z0 - pz, 0, pz - z1));
    if (this.roadPts.some((p) => gap(p.x, p.y) < ROAD_WIDTH / 2 + 0.14)) return false;
    for (const s of this.slots) {
      if (gap(s.pos.x, s.pos.z + 0.2) < 0.75) return false;
      // Seen from the camera, something tall in front of a token would cover it.
      if (z1 > s.pos.z && s.pos.z > z0 - h * 0.7 && s.pos.x > x0 - 0.6 && s.pos.x < x1 + 0.6) return false;
    }
    return !this.placed.some((p) => gap(p.x, p.z) < p.r);
  }

  /**
   * Reserve a rectangle as a row of circles.
   * @param x0 - left
   * @param x1 - right
   * @param z0 - back
   * @param z1 - front
   */
  private takeBox(x0: number, x1: number, z0: number, z1: number): void {
    const wide = x1 - x0 > z1 - z0;
    const r = Math.min(x1 - x0, z1 - z0) / 2;
    const length = Math.max(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.ceil(length / (r * 1.4)));
    for (let i = 0; i < n; i++) {
      const at = n === 1 ? length / 2 : r + ((length - 2 * r) * i) / (n - 1);
      this.take(wide ? x0 + at : (x0 + x1) / 2, wide ? (z0 + z1) / 2 : z0 + at, r * 1.1);
    }
  }

  /**
   * Whether a water landmark lies near this stretch of shore.
   * @param z - world z
   * @returns true if the water there is taken
   */
  harbour(z: number): boolean {
    return this.water.some((w) => Math.abs(w - z) < 1.8);
  }

  /** Raw access for one-off parts (piers, terraces). */
  get raw(): ModelBuilder {
    return this.solid;
  }

  /**
   * Finish.
   * @returns the region bake
   */
  build(): RegionBake {
    return { solid: this.solid.build(), glow: this.glow.build(), shadows: this.shadows, seaTaken: this.placed.filter((p) => p.x < shoreX(p.z) + 0.2) };
  }
}

/** Wall, window and trim colors of the fill blocks: white first, with muted Mediterranean tints. */
const BLOCK_LOOKS: readonly (readonly [string, string, string])[] = [
  [C.stucco, C.window, C.stucco],
  [C.stuccoCream, C.woodDark, C.coral],
  ['#EFC9AE', C.window, C.stucco],
  ['#CFE0D6', C.navy, C.stucco],
  ['#F1DC9C', C.window, C.stuccoShade],
  ['#D6DEE8', C.navy, C.sea],
];

/** Glass tints of the fill towers. */
const TOWER_GLASS = [C.glass, C.glassDark, '#A9C7C2', '#C9B69A', '#7E97B8'];

/**
 * A fill block with its own size, plan and roof.
 * @param rg - region, for its random sequence
 * @param floors - [fewest, most] floors
 * @returns a builder for Region.fill
 */
function block(rg: Region, floors: [number, number]): (look: number) => PropModel {
  return (look) => {
    const [wall, glazing, trim] = BLOCK_LOOKS[look]!;
    const n = floors[0] + Math.floor(rg.rnd() * (floors[1] - floors[0] + 1));
    const style = { glazing, trim, round: rg.rnd() < 0.6, roof: rg.pick(['heater', 'pergola', 'garden'] as const) };
    return bauhaus(n, wall, 0.75 + rg.rnd() * 0.5, 0.48 + rg.rnd() * 0.16, style);
  };
}

/**
 * A fill tower with its own height, width, plan and glass.
 * @param rg - region, for its random sequence
 * @returns a builder for Region.fill
 */
function highRise(rg: Region): (look: number) => PropModel {
  return (look) => tower(7 + Math.floor(rg.rnd() * 9), TOWER_GLASS[look]!, 0.42 + rg.rnd() * 0.22, rg.rnd() < 0.35);
}

/** Where the sea front's breakwaters and sailboats sit, shared with the swimmers' layout so they keep clear. */
export const BREAKWATER = { first: 2.2, step: 4.3, halfLength: 0.9, offset: 1.05 } as const;
/** The two sailboats of a sea front: z from the stretch's near/far end, and offset from the shore. */
export const SAILBOATS = [{ from: 'near', dz: -4.4, offset: 0.85 }, { from: 'far', dz: 1.6, offset: 2.0 }] as const;

/**
 * The sea front every stretch shares: palms and lamps along the promenade, a breakwater with
 * surf offshore and now and then a boat.
 * @param rg - region
 */
function seaFront(rg: Region): void {
  const palms = [palm(0.2), palm(2.4), palm(4.1)];
  const post = lamp();
  const seat = bench();
  const [near, far] = rg.bounds;
  let k = 0;
  for (let z = near - 0.5; z > far + 0.3; z -= 0.8, k++) {
    const x = sandEdgeX(rg.slots, z) + PROMENADE_WIDTH * 0.55;
    if (k % 3 === 0) rg.add(post, 0.08, x - 0.12, z);
    else if (k % 3 === 1) rg.add(rg.pick(palms), 0.42, x + 0.2, z, rg.rnd() * 6.28);
    else rg.add(seat, 0.2, x, z, -Math.PI / 2);
  }
  // Breakwaters: separate runs with gaps, parallel to the shore.
  for (let z = near - BREAKWATER.first, i = 0; z > far; z -= BREAKWATER.step, i++) {
    if (!rg.harbour(z)) rg.put(breakwater(31 + i * 7 + Math.round(near), 9), shoreX(z) - 1.05, WATER_Y, z, i % 2 ? 0.16 : -0.14);
  }
  if (!rg.harbour(near - 4.4)) rg.put(sailboat(rg.pick([C.red, C.blue, C.navy])), shoreX(near - 4.4) - 0.85, WATER_Y, near - 4.4, 0.5 + rg.rnd(), 0.9);
  if (!rg.harbour(far + 1.6)) rg.put(sailboat(rg.pick([C.orange, C.sea])), shoreX(far + 1.6) - 2.0, WATER_Y, far + 1.6, 2 + rg.rnd());
}

/**
 * Umbrellas, loungers and towels on a strip of sand.
 * @param rg - region
 * @param rows - clusters to try
 */
function sandClusters(rg: Region, rows: number): void {
  const shade = [umbrella(C.red), umbrella(C.red), umbrella(C.orange)];
  const bed = lounger();
  let done = 0;
  for (let i = 0; i < rows * 10 && done < rows; i++) {
    const z = rg.z();
    const lo = shoreX(z) + 0.4;
    const hi = sandEdgeX(rg.slots, z) - 0.25;
    if (hi <= lo) continue;
    const x = lo + rg.rnd() * (hi - lo);
    if (!rg.add(rg.pick(shade), 0.3, x, z)) continue;
    done++;
    // A pair of loungers under each umbrella, facing the water.
    for (const dx of [-0.13, 0.13]) rg.put(bed, x + dx, heightAt(rg.slots, z), z + 0.32, -0.25);
    rg.take(x, z + 0.42, 0.22);
  }
}

/**
 * The office park and its boulevard: rounded Bauhaus blocks along the road with glass towers behind.
 * @param rg - region
 */
function officePark(rg: Region): void {
  const [near, far] = rg.bounds;
  // The one-off landmarks claim their spots first; ordinary blocks fill in around them.
  rg.landmark(CITY.towerRound(), { x: 2.9, z: -6.2, scale: 0.7 });
  rg.landmark(CITY.towerTriangle(), { x: 2.9, z: -7.6, scale: 0.7 });
  rg.landmark(CITY.towerSquare(), { x: 2.9, z: -4.9, scale: 0.7 });
  rg.landmark(CITY.bauhausShip(), { x: 2.4, z: -0.8, rot: -0.25 });
  rg.landmark(CITY.bauhausThermometer(), { x: -0.5, z: -2.6, rot: 0.2, scale: 0.95 });
  rg.landmark(CITY.fountainSquare(), { x: 0.3, z: 1.5, scale: 0.75 });
  rg.landmark(CITY.bauhausPergola(), { x: 2.4, z: 1.2, rot: -0.2 });
  rg.landmark(CITY.waterTower(), { x: -0.7, z: -6.6, scale: 0.85 });
  rg.landmark(CITY.bauhausPilotis(), { x: 2.6, z: 3.6, rot: -0.2 });
  rg.landmark(COAST.coffeeKiosk.build(), { x: -0.6, z: -0.7 });
  rg.landmark(COAST.bikeCluster.build(), { x: -0.6, z: 0.2, rot: 0.3 });
  const rise = highRise(rg);
  for (let z = near - 0.8; z > far + 0.4; z -= 1.15) rg.fill(rise, TOWER_GLASS.length, 0.36, 3.9 + rg.rnd() * 0.8, z, (rg.rnd() - 0.5) * 0.5);
  rg.fillScatter(10, 0.5, 1.2, 3.4, block(rg, [2, 6]), BLOCK_LOOKS.length, 0.7);
  rg.fillScatter(4, 0.42, -0.9, 1.2, block(rg, [2, 3]), BLOCK_LOOKS.length, 0.6);
  rg.scatter(5, 0.3, -1.2, 3.4, [car(C.stucco), car(C.red), car(C.blue), car(C.yellow)], 0.3);
  sandClusters(rg, 7);
  seaFront(rg);
  const trees = [streetTree(C.palm), streetTree('#5C9A4C')];
  rg.scatter(26, 0.24, -1.4, 3.6, trees, 6);
  rg.scatter(30, 0.13, -1.4, 3.6, [bush(C.palm), bush(C.palmLight)], 6);
}

/** Awning colours of the White City's kiosks and balconies: pastel, never loud. */
const WHITE_AWNINGS = [C.sea, C.coral, C.yellow, '#8FC7B4', C.blue, '#EE9C86'];

/**
 * A green bike lane running beside the road on its inland side, with a white bike mark now and
 * then. Flat boxes along the road samples, so it adds triangles but no draw call.
 * @param rg - region
 */
function bikeLane(rg: Region): void {
  const [near, far] = rg.bounds;
  const off = ROAD_WIDTH / 2 + 0.2;
  const pts = rg.roadPts.filter((p) => p.y < near - 0.2 && p.y > far + 0.2);
  for (let i = 0; i + 1 < pts.length; i += 2) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const yaw = Math.atan2(b.x - a.x, b.y - a.y);
    const x = (a.x + b.x) / 2 + off;
    const z = (a.y + b.y) / 2;
    const y = heightAt(rg.slots, z) + ROAD_LIFT + 0.012;
    rg.raw.add(rbox(0.17, 0.014, len + 0.01, 0.002), C.bikeLane, { pos: [x, y, z], rot: [0, yaw, 0] });
    if (i % 14 === 0) rg.raw.add(rbox(0.05, 0.016, 0.07, 0.002), C.white, { pos: [x, y + 0.002, z], rot: [0, yaw, 0] });
  }
}

/**
 * The White City (Dizengoff and Rothschild): a roundabout fountain at the gate, white balcony
 * blocks and Bauhaus apartment houses, pavement kiosks and cafe tables, palms, a bike lane and
 * street cats.
 * @param rg - region
 */
function whiteCityDistrict(rg: Region): void {
  const [near, far] = rg.bounds;
  const span = near - far;
  // The roundabout is the gate: a traffic island with a fountain beside the road's first bend.
  rg.landmark(WHITE.roundaboutFountain(), { x: 2.0, z: near - 0.8 });
  rg.landmark(CITY.bauhausShip(), { x: 2.5, z: near - span * 0.35, rot: -0.2 });
  rg.landmark(CITY.bauhausThermometer(), { x: -0.5, z: near - span * 0.55, rot: 0.2, scale: 0.9 });
  rg.landmark(COAST.coffeeKiosk.build(), { x: -0.6, z: near - span * 0.2 });
  rg.landmark(COAST.bikeCluster.build(), { x: -0.55, z: near - span * 0.78, rot: 0.3 });
  bikeLane(rg);
  const balconies = (look: number): PropModel => WHITE.balconyBlock(3 + Math.floor(rg.rnd() * 3), WHITE_AWNINGS[look]!, 0.7 + rg.rnd() * 0.5);
  rg.fillScatter(9, 0.5, 1.3, 3.5, balconies, WHITE_AWNINGS.length, 0.3);
  rg.fillScatter(8, 0.5, 1.2, 3.4, block(rg, [2, 5]), BLOCK_LOOKS.length, 0.6);
  rg.fillScatter(4, 0.42, -1.0, -0.2, block(rg, [2, 3]), BLOCK_LOOKS.length, 0.5);
  const rise = highRise(rg);
  for (let z = near - 1; z > far + 0.5; z -= 1.5) rg.fill(rise, TOWER_GLASS.length, 0.36, 4.0 + rg.rnd() * 0.8, z, (rg.rnd() - 0.5) * 0.5);
  // Pavement life along the road: kiosks, tables and cats.
  for (let z = near - 1.4, k = 0; z > far + 0.5; z -= 0.9, k++) {
    const x = roadX(rg, z) + (k % 2 ? 1.05 : -1.05);
    rg.add(k % 3 === 0 ? WHITE.kiosk(WHITE_AWNINGS[k % WHITE_AWNINGS.length]!) : cafeTable(), 0.28, x, z, k % 2 ? -0.3 : 0.3);
  }
  const cats = [WHITE.wallCat(), WHITE.wallCat('#8E8E96'), WHITE.wallCat('#2B2B33'), WHITE.wallCat('#F2E2C0')];
  rg.scatter(8, 0.14, -1.2, 3.4, cats, 6);
  rg.scatter(5, 0.3, -1.2, 3.4, [car(C.stucco), car(C.blue), car(C.yellow)], 0.3);
  seaFront(rg);
  rg.scatter(22, 0.42, -1.4, 3.6, [palm(0.5), palm(3.0), streetTree(C.palm)], 6);
  rg.scatter(26, 0.13, -1.4, 3.6, [bush(C.palm), bush(C.palmLight)], 6);
}

/**
 * The city beach: painted lifeguard stations, rows of loungers, striped umbrellas.
 * @param rg - region
 */
function beach(rg: Region): void {
  const [near, far] = rg.bounds;
  const span = near - far;
  const marina = near - span * 0.45;
  rg.landmark(COAST.marinaPier.build(), { x: 0.12, z: marina, scale: 0.62, zone: 'water' });
  rg.landmark(COAST.surfersWave.build(), { x: -0.1, z: near - 2.2, scale: 0.85, zone: 'water' });
  // Four different lifeguard stations along the sand.
  rg.landmark(COAST.lifeguardTowerPortrait.build(), { x: -1.3, z: near - 1.2, rot: 0.3, scale: 1.1, zone: 'sand' });
  rg.landmark(COAST.lifeguardTowerStairs.build(), { x: 2.3, z: near - span * 0.35, rot: -0.2, zone: 'sand' });
  rg.landmark(COAST.lifeguardTowerMonster.build(), { x: -1.3, z: near - span * 0.72, rot: 0.3, scale: 1.1, zone: 'sand' });
  rg.landmark(COAST.lifeguardTowerPod.build(), { x: 2.3, z: far + 1.2, rot: -0.3, zone: 'sand' });
  rg.landmark(COAST.volleyCourt.build(), { x: 2.4, z: near - 2.4, zone: 'sand' });
  rg.landmark(COAST.matkotPlayers.build(), { x: -1.2, z: near - 3.6, zone: 'sand' });
  rg.landmark(COAST.surfRack.build(), { x: -1.0, z: near - 5.4, rot: 0.2, zone: 'sand' });
  rg.landmark(COAST.juiceKiosk.build(), { x: 2.3, z: near - 4.4, rot: -0.2 });
  rg.landmark(COAST.pergola.build(), { x: -0.8, z: near - span * 0.6, rot: 0.25 });
  rg.landmark(COAST.outdoorGym.build(), { x: 2.3, z: near - span * 0.66 });
  rg.landmark(COAST.iceCreamCart.build(), { x: -0.9, z: near - span * 0.86, rot: -0.3 });
  seaFront(rg);
  sandClusters(rg, 9);
  // Inland side: loose groups of shade and sunbeds, palms and the hotel towers.
  const shade = umbrella(C.red);
  const bed = lounger();
  for (let row = 0, z = near - 0.6; z > far + 0.6; z -= 1.15, row++) {
    for (let x = 1.0 + (row % 2) * 0.4; x < 3.6; x += 1.0) {
      if (rg.rnd() < 0.4 || !rg.add(shade, 0.3, x, z + rg.rnd() * 0.3)) continue;
      for (const dx of [-0.13, 0.13]) rg.put(bed, x + dx, heightAt(rg.slots, z + 0.4), z + 0.45);
    }
  }
  rg.scatter(9, 0.42, -1.2, 3.4, [palm(0.6), palm(3.3)], 6);
  rg.scatter(36, 0.12, -1.6, 3.4, [towel(C.blue), towel(C.coral), towel(C.sea), paddles(), surfboard(C.sea), surfboard(C.coral), surfboard(C.yellow)], 1.2);
  const rise = highRise(rg);
  for (const [x, z] of [[3.2, near - 3.4], [3.3, near - span * 0.82]] as const) rg.fill(rise, TOWER_GLASS.length, 0.34, x, z, 0.3);
  for (let z = near - 1; z > far + 0.5; z -= 1.6) rg.fill(rise, TOWER_GLASS.length, 0.36, 4.1 + rg.rnd() * 0.8, z, (rg.rnd() - 0.5) * 0.6);
}

/**
 * The open-air market: two tight rows of awnings flanking the lane, spice sacks and crates.
 * @param rg - region
 */
function market(rg: Region): void {
  const [near, far] = rg.bounds;
  const stalls = [
    stall(C.red, [C.orange, C.red, C.yellow]),
    stall(C.blue, [C.red, '#7FA83A', C.orange]),
    stall(C.coral, ['#7A3E6A', C.yellow, '#7FA83A']),
    stall(C.palm, [C.orange, C.yellow, C.red]),
  ];
  rg.landmark(CITY.spiceStall(), { x: -0.6, z: near - 1.5, rot: 0.2 });
  rg.landmark(CITY.juiceStall(), { x: 2.2, z: near - 3.4, rot: -0.2 });
  rg.landmark(CITY.breadStall(), { x: -0.4, z: near - 5.2, rot: 0.2 });
  // Two short rows hug each side of the road, so it reads as a market lane.
  let k = 0;
  for (let z = near - 0.4; z > far + 0.3; z -= 0.74) {
    for (const off of [1.0, 1.75]) {
      for (const sd of [-1, 1]) {
        const x = roadX(rg, z) + sd * off;
        if (x > sandEdgeX(rg.slots, z) + PROMENADE_WIDTH + 0.3 && rg.add(stalls[k % stalls.length]!, 0.36, x, z, -sd * 0.22)) k++;
      }
    }
  }
  seaFront(rg);
  rg.scatter(18, 0.2, -1.4, 3.8, [spices(), crates(C.orange), crates(C.red), cafeTable()], 0.8);
  // The low plastered and tiled houses that wall the market in.
  const walls = [C.stoneLight, C.stucco, C.coral, C.stuccoCream, '#CFE0D6', '#F1DC9C'];
  const house = (look: number): PropModel =>
    rg.rnd() < 0.3
      ? block(rg, [2, 3])(look)
      : stoneHouse(walls[look]!, 0.6 + rg.rnd() * 0.35, 0.5 + rg.rnd() * 0.4, rg.pick(['tile', 'flat', 'tile', 'dome'] as const));
  rg.fillScatter(40, 0.45, -1.4, 5.4, house, walls.length, 0.7);
  rg.scatter(14, 0.2, -1.4, 3.8, [streetTree(C.palm), crates(C.yellow), spices()], 6);
}

/**
 * The old port town: limestone houses climbing a rise around the clock tower, a quay with
 * fishing boats.
 * @param rg - region
 */
function oldPort(rg: Region): void {
  const [near, far] = rg.bounds;
  const pad = rg.slots.filter((s) => STOPS[s.stop]!.region === REGION.festival)[0]!.pos;
  // The clock tower stands beside the level, on the open side of the road.
  const towerX = pad.x > 0.3 ? pad.x - 2.0 : pad.x + 2.0;
  const tw = clockTower();
  rg.put(tw, towerX, heightAt(rg.slots, pad.z - 0.8), pad.z - 0.8, 0, 1.15);
  rg.take(towerX, pad.z - 0.8, 1.15);
  rg.landmark(CITY.stoneChurch(), { x: 2.2, z: pad.z - 2.6, rot: -0.15 });
  rg.landmark(CITY.domedHall(), { x: 2.2, z: pad.z - 0.2, rot: -0.15 });
  rg.landmark(CITY.stoneArchBlock(), { x: -0.5, z: pad.z - 3.2, rot: 0.15 });
  rg.landmark(COAST.portWallGate.build(), { x: -0.4, z: pad.z - 1.6, rot: 0.2, scale: 0.9 });
  rg.landmark(COAST.lighthouse.build(), { x: -0.35, z: pad.z - 1.2, scale: 0.9, zone: 'water' });
  const stones = [C.stone, C.stoneLight, C.stoneDark, C.stucco, '#E3B58C'];
  const green = [streetTree(C.palm), cypress(), cypress()];
  for (let z = near - 0.5; z > far + 0.4; z -= 0.8) {
    for (let x = -1.3 + rg.rnd() * 0.3; x < 5.2; x += 0.62 + rg.rnd() * 0.35) {
      const hz = z + (rg.rnd() - 0.5) * 0.3;
      // Further inland the houses stack higher, like a town on a hill.
      const rise = Math.max(0, x - 1.6) * 0.26;
      const h = heightAt(rg.slots, hz);
      if (rg.rnd() < 0.18) {
        rg.add(rg.pick(green), 0.2, x, hz, rg.rnd() * 6);
        continue;
      }
      if (!rg.free(x, hz, 0.34)) continue;
      rg.take(x, hz, 0.36);
      if (rise > 0) rg.raw.add(rbox(0.74, rise, 0.6, 0.02), C.stoneDark, { pos: [x, h + rise / 2, hz] });
      const roof = rg.pick(['flat', 'flat', 'flat', 'tile', 'dome'] as const);
      const home = stoneHouse(stones[rg.look(x, hz, stones.length)]!, 0.55 + rg.rnd() * 0.38, 0.45 + rg.rnd() * 0.48, roof);
      rg.put(home, x, h + rise, hz, (rg.rnd() - 0.5) * 0.6, 0.85 + rg.rnd() * 0.3);
    }
  }
  // Wooden jetty into the harbour with boats tied alongside.
  const jz = pad.z + 0.6;
  const jx = shoreX(jz);
  for (let x = jx - 1.3; x < jx; x += 0.13) rg.raw.add(rbox(0.11, 0.04, 0.4, 0.006), Math.round(x * 8) % 2 ? C.wood : C.woodDark, { pos: [x, WATER_Y + 0.12, jz] });
  for (let x = jx - 1.25; x < jx; x += 0.55) for (const dz of [-0.2, 0.2]) rg.raw.add(cyl(0.035, 0.035, 0.34, 5), C.woodDark, { pos: [x, WATER_Y + 0.06, jz + dz] });
  const hulls = [C.blue, C.red, C.sea, C.orange, C.navy];
  const moorings: [number, number, number][] = [[-0.85, 0.55, 0.1], [-0.8, -0.3, -0.15], [-0.65, 1.7, 1.7], [-1.6, 1.3, -0.3], [-0.7, -2.8, 1.5], [-1.5, -2.4, 0.4]];
  moorings.forEach(([dx, dz, rot], i) => rg.put(fishingBoat(hulls[i % hulls.length]!), shoreX(jz + dz) + dx, WATER_Y, jz + dz, rot));
  seaFront(rg);
  rg.scatter(5, 0.42, -1.6, 3.5, [palm(1.2), palm(3.8)], 6);
  rg.scatter(6, 0.16, -1.6, 3.5, [bush(C.palm), crates(C.orange)], 6);
}

/**
 * How each region is dressed, by region id. Open-ended: a new district adds its dresser here (or
 * none, and its stretch stays bare ground).
 */
const DRESSERS: Readonly<Record<string, (rg: Region) => void>> = {
  [REGION.office]: officePark,
  [REGION.beach]: beach,
  [REGION.whiteCity]: whiteCityDistrict,
  [REGION.market]: market,
  [REGION.festival]: oldPort,
};

/** The gate emblem a region's entrance carries; regions not listed get no gate. */
const GATES: Readonly<Record<string, 'beach' | 'market' | 'port'>> = {
  [REGION.beach]: 'beach',
  [REGION.market]: 'market',
  [REGION.festival]: 'port',
};

/**
 * The gate at a stretch's near edge, turned across the road.
 * @param rg - region
 * @param curve - road
 */
function entrance(rg: Region, curve: THREE.CatmullRomCurve3): void {
  if (rg.stop.region === REGION.office) return; // The road starts here; there is nothing to span.
  const kind = GATES[rg.stop.region];
  if (!kind) return;
  const z = rg.bounds[0] + 0.3;
  const len = curve.getLength();
  const p = new THREE.Vector3();
  let best = 0;
  let bestD = Infinity;
  for (let d = 0; d <= len; d += 0.05) {
    curve.getPointAt(d / len, p);
    if (Math.abs(p.z - z) < bestD) {
      bestD = Math.abs(p.z - z);
      best = d / len;
    }
  }
  curve.getPointAt(best, p);
  const t = curve.getTangentAt(best);
  // Turned only part of the way with the road, so the emblem keeps facing the player.
  rg.put(kind === 'market' ? CITY.marketEntrance() : gate(kind, ROAD_WIDTH / 2 + 0.3, rg.stop.accent), p.x, heightAt(rg.slots, p.z), p.z, Math.atan2(-t.x, -t.z) * 0.6);
  rg.take(p.x, p.z, 0.9);
}

/**
 * The road's x at a given z (the road only ever climbs toward -z, so there is one).
 * @param rg - region
 * @param z - world z
 * @returns x of the nearest road sample
 */
function roadX(rg: Region, z: number): number {
  let best = rg.roadPts[0]!;
  for (const p of rg.roadPts) if (Math.abs(p.y - z) < Math.abs(best.y - z)) best = p;
  return best.x;
}

/**
 * Dress every region.
 * @param slots - pads
 * @param curve - road
 * @returns baked props per region, in stop order
 */
export function buildProps(slots: readonly MapSlot[], curve: THREE.CatmullRomCurve3): RegionBake[] {
  const roadPts: THREE.Vector2[] = [];
  const len = curve.getLength();
  for (let d = 0; d <= len; d += 0.15) {
    const p = curve.getPointAt(d / len);
    roadPts.push(new THREE.Vector2(p.x, p.z));
  }
  return regionSpans(slots).map((bounds, i) => {
    const rg = new Region(slots, roadPts, bounds, STOPS[i]!, 500 + i * 77);
    entrance(rg, curve);
    // A region nobody has dressed yet stays bare ground rather than failing.
    DRESSERS[STOPS[i]!.region]?.(rg);
    return rg.build();
  });
}
