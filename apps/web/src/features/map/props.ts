import * as THREE from 'three';
import { cyl, decoRandom, rbox } from '../../rendering/models/build';
import { Baker } from './bake';
import {
  C,
  MURALS,
  bauhaus,
  volleyball,
  cypress,
  beachCafe,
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
  lifeguardTower,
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
} from './mapModels';
import type { PropModel } from './mapModels';
import { REGION, STOPS, WATER_Y, heightAt, regionSpans } from './mapLayout';
import type { MapSlot, MapStop } from './mapLayout';
import { PROMENADE_WIDTH, ROAD_WIDTH, sandEdgeX, shoreX } from './terrain';

/**
 * Dresses the coast: places the models of mapModels.ts stretch by stretch and bakes them per
 * region into two geometries (solid and glow), so the whole map stays at a handful of draw
 * calls. Placement is seeded, so the city looks the same on every visit.
 */

/** Baked geometry of one region. */
export interface RegionBake {
  solid: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
}

/** A taken footprint. */
interface Spot {
  x: number;
  z: number;
  r: number;
}

/** Placement state of one region. */
class Region {
  private solid = new Baker();
  private glow = new Baker();
  private placed: Spot[] = [];
  private looks: { x: number; z: number; look: number }[] = [];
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

  /** Raw access for one-off parts (piers, terraces). */
  get raw(): Baker {
    return this.solid;
  }

  /**
   * Finish.
   * @returns the region bake
   */
  build(): RegionBake {
    return { solid: this.solid.build(), glow: this.glow.build() };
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
  for (let z = near - 2.2, i = 0; z > far; z -= 4.3, i++) {
    rg.put(breakwater(31 + i * 7 + Math.round(near), 9), shoreX(z) - 1.05, WATER_Y, z, i % 2 ? 0.16 : -0.14);
  }
  rg.put(sailboat(rg.pick([C.red, C.blue, C.navy])), shoreX(near - 4.4) - 0.85, WATER_Y, near - 4.4, 0.5 + rg.rnd(), 0.9);
  rg.put(sailboat(rg.pick([C.orange, C.sea])), shoreX(far + 1.6) - 2.0, WATER_Y, far + 1.6, 2 + rg.rnd());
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
 * The White City: rounded Bauhaus blocks along the boulevard with glass towers behind.
 * @param rg - region
 */
function whiteCity(rg: Region): void {
  const [near, far] = rg.bounds;
  // Skyline: a dense cluster of slim towers. The nearest ones stand where the first screen
  // sees them, the rest fill the inland edge for wider screens.
  const rise = highRise(rg);
  for (const [x, z] of [[2.85, -1.7], [3.35, -2.5], [2.9, -6.3], [3.4, -7.0], [3.1, 2.0]] as const) rg.fill(rise, TOWER_GLASS.length, 0.34, x, z, 0.3);
  for (let z = near - 0.8; z > far + 0.4; z -= 1.15) rg.fill(rise, TOWER_GLASS.length, 0.36, 3.9 + rg.rnd() * 0.8, z, (rg.rnd() - 0.5) * 0.5);
  // Hand-set around the first screen so the opening view always shows the architecture.
  for (const [x, z] of [[2.55, 1.0], [-0.75, -2.0], [2.75, -4.4], [-0.9, -7.6], [2.6, -9.3], [2.6, 3.4]] as const) {
    rg.fill(block(rg, [3, 6]), BLOCK_LOOKS.length, 0.42, x, z, x > 0 ? -0.22 : 0.22);
  }
  rg.fillScatter(10, 0.5, 1.2, 3.4, block(rg, [2, 6]), BLOCK_LOOKS.length, 0.7);
  rg.fillScatter(4, 0.42, -0.9, 1.2, block(rg, [2, 3]), BLOCK_LOOKS.length, 0.6);
  rg.scatter(5, 0.3, -1.2, 3.4, [car(C.stucco), car(C.red), car(C.blue), car(C.yellow)], 0.3);
  sandClusters(rg, 7);
  seaFront(rg);
  const trees = [streetTree(C.palm), streetTree('#5C9A4C')];
  rg.scatter(26, 0.24, -1.4, 3.6, trees, 6);
  rg.scatter(30, 0.13, -1.4, 3.6, [bush(C.palm), bush(C.palmLight)], 6);
}

/**
 * The city beach: painted lifeguard stations, rows of loungers, striped umbrellas.
 * @param rg - region
 */
function beach(rg: Region): void {
  const [near, far] = rg.bounds;
  const span = near - far;
  const stations: [number, number][] = [
    [-1.25, near - 1.2],
    [2.5, near - span * 0.4],
    [-1.3, near - span * 0.72],
    [2.4, far + 0.9],
  ];
  stations.forEach(([x, z], i) => {
    const m = lifeguardTower(MURALS[i % MURALS.length]!);
    // Nudge sideways until the spot is clear of the road.
    for (const dx of [0, -0.3, 0.3, -0.6, 0.6]) if (rg.add(m, 0.46, x + dx, z, x < 0 ? 0.3 : -0.3, 1.15)) break;
  });
  seaFront(rg);
  // Volleyball courts and beach cafes break up the sunbeds.
  const court = volleyball();
  const cafe = beachCafe();
  for (const [x, z] of [[2.4, near - 2.6], [2.3, near - span * 0.66]] as const) {
    for (const dx of [0, -0.3, 0.3, 0.6]) if (rg.add(court, 0.75, x + dx, z)) break;
  }
  for (const [x, z] of [[2.5, near - 4.6], [-1.2, near - span * 0.5], [2.6, far + 2.6]] as const) {
    for (const dx of [0, -0.3, 0.3, 0.6]) if (rg.add(cafe, 0.6, x + dx, z, x < 0 ? 0.3 : -0.3)) break;
  }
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
  const moorings: [number, number, number][] = [[-0.85, 0.55, 0.1], [-0.8, -0.5, -0.15], [-0.6, -1.5, 1.4], [-1.7, -1.1, 0.4], [-0.65, 1.7, 1.7], [-1.6, 1.3, -0.3], [-0.7, -2.8, 1.5]];
  moorings.forEach(([dx, dz, rot], i) => rg.put(fishingBoat(hulls[i % hulls.length]!), shoreX(jz + dz) + dx, WATER_Y, jz + dz, rot));
  seaFront(rg);
  rg.scatter(5, 0.42, -1.6, 3.5, [palm(1.2), palm(3.8)], 6);
  rg.scatter(6, 0.16, -1.6, 3.5, [bush(C.palm), crates(C.orange)], 6);
}

/**
 * The gate at a stretch's near edge, turned across the road.
 * @param rg - region
 * @param curve - road
 */
function entrance(rg: Region, curve: THREE.CatmullRomCurve3): void {
  if (rg.stop.region === REGION.office) return; // The road starts here; there is nothing to span.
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
  const kind = rg.stop.region === REGION.beach ? 'beach' : rg.stop.region === REGION.market ? 'market' : 'port';
  // Turned only part of the way with the road, so the emblem keeps facing the player.
  rg.put(gate(kind, ROAD_WIDTH / 2 + 0.3, rg.stop.accent), p.x, heightAt(rg.slots, p.z), p.z, Math.atan2(-t.x, -t.z) * 0.6);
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
  const dressers = { office: whiteCity, beach, market, festival: oldPort };
  return regionSpans(slots).map((bounds, i) => {
    const rg = new Region(slots, roadPts, bounds, STOPS[i]!, 500 + i * 77);
    entrance(rg, curve);
    dressers[STOPS[i]!.region](rg);
    return rg.build();
  });
}
