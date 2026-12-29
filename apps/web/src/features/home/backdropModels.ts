import * as THREE from 'three';
import { cyl, rbox, sphere } from '../../rendering/models/build';
import { ModelBuilder, MOTION, bands } from '../../rendering/models/build';
import type { Paint } from '../../rendering/models/build';

/**
 * Models made only for the title backdrop: the Azrieli trio, glass towers and cranes, beachfront
 * hotels, White City cubes with their rooftop kit, and a few street props the map does not have
 * (beach-chair rows, stone seat blobs, a light-rail tram, shade huts). Same conventions as the map's
 * models: one merged vertex-colour geometry, base on y = 0, front toward +z, so they bake into the
 * backdrop's single mesh. Detail is kept to what a phone can resolve: the far models are bare
 * silhouettes, only the near White City blocks get balconies, portholes and air-conditioner boxes.
 */

/** A model split by material: solid paint, plus unlit glowing parts. */
export interface BackdropModel {
  solid: THREE.BufferGeometry;
  glow?: THREE.BufferGeometry;
}

/** Palette of the Tel Aviv study: white walls with lavender shade, glass blue-grey, loud beach accents. */
export const TLV = {
  white: '#F4EFE6',
  cream: '#E9DFC8',
  sandWall: '#E2CBA3',
  ochre: '#E2C58A',
  concrete: '#CFC6B8',
  ribbon: '#5E7388',
  ac: '#D9D9D4',
  tank: '#FBFAF6',
  panel: '#2B3446',
  glass: '#7C93A8',
  glassDark: '#5B7088',
  steel: '#8C96A3',
  teal: '#1FA3A0',
  yellow: '#F2C230',
  orange: '#F07A2A',
  red: '#D6453D',
  pink: '#E86A9A',
  blue: '#2C6FB7',
  navy: '#20376B',
  bougainvillea: '#C2307A',
  chairOrange: '#F08A24',
  chairRed: '#D83B2E',
  wood: '#C9A36B',
  woodDark: '#8A6B4A',
  stone: '#D9CFC0',
  tram: '#ECEFF2',
  lamp: '#FFC766',
  green: '#4C9A6A',
} as const;

/**
 * Build a model from a solid and a glow baker.
 * @param fn - fills the bakers
 * @returns the model
 */
function model(fn: (s: ModelBuilder, g: ModelBuilder) => void): BackdropModel {
  const s = new ModelBuilder(MOTION);
  const g = new ModelBuilder(MOTION);
  fn(s, g);
  return { solid: s.build(), glow: g.empty ? undefined : g.build() };
}

/** Window light colours: mostly warm tungsten, some cool office white. */
const WINDOW_WARM = '#FFD27A';
const WINDOW_COOL = '#D6EAFF';

/**
 * A repeatable 0..1 value for a (row, column, salt) triple, so which windows are lit is the same
 * on every load and differs from one building to the next.
 * @param i - row
 * @param j - column
 * @param salt - per-building number
 * @returns a value in [0, 1)
 */
function pick(i: number, j: number, salt: number): number {
  const s = Math.sin(i * 12.9898 + j * 78.233 + salt * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

/** Where and how a facade's lit windows are laid out. */
interface LitGrid {
  /** Storeys and window columns. */
  rows: number;
  cols: number;
  /** Facade width, height of one storey, and the y of the first storey's base. */
  w: number;
  rowH: number;
  y0: number;
  /** z of the facade plane. */
  z: number;
  /** Window size. */
  winW: number;
  winH: number;
  /** Share of storeys that are lit (an office floor with its lights on), and the building's salt. */
  share: number;
  salt: number;
}

/**
 * Lit windows on a flat facade: whole storeys have their lights on (most of their windows glow),
 * with a few stray lit windows elsewhere, like an evening skyline. They go into the unlit glow
 * baker, so they stay bright against the dusk shade.
 * @param g - glow baker
 * @param grid - the facade layout
 */
function litWindows(g: ModelBuilder, grid: LitGrid): void {
  for (let i = 0; i < grid.rows; i++) {
    const floorOn = pick(i, 0, grid.salt) < grid.share;
    for (let j = 0; j < grid.cols; j++) {
      const on = floorOn ? pick(i, j + 1, grid.salt) < 0.78 : pick(i, j + 1, grid.salt) < 0.05;
      if (!on) continue;
      const tone = pick(j, i, grid.salt + 5) < 0.8 ? WINDOW_WARM : WINDOW_COOL;
      g.add(new THREE.PlaneGeometry(grid.winW, grid.winH), tone, { pos: [((j + 0.5) / grid.cols - 0.5) * grid.w, grid.y0 + (i + 0.5) * grid.rowH, grid.z] });
    }
  }
}

/**
 * Round a box's x ends: a box plus two half cylinders (the Bauhaus streamline corner).
 * @param b - baker
 * @param w - total width
 * @param h - height
 * @param d - depth
 * @param color - paint
 * @param y - base
 * @param roundLeft - round the left end
 * @param roundRight - round the right end
 */
function pillSlab(b: ModelBuilder, w: number, h: number, d: number, color: Paint, y: number, roundLeft: boolean, roundRight: boolean): void {
  const lead = (roundLeft ? d / 2 : 0) + (roundRight ? d / 2 : 0);
  const cx = ((roundLeft ? d / 2 : 0) - (roundRight ? d / 2 : 0)) / 2;
  b.add(new THREE.BoxGeometry(w - lead, h, d), color, { pos: [cx, y + h / 2, 0] });
  if (roundLeft) b.add(new THREE.CylinderGeometry(d / 2, d / 2, h, 8, 1, false, Math.PI, Math.PI), color, { pos: [-w / 2 + d / 2, y + h / 2, 0] });
  if (roundRight) b.add(new THREE.CylinderGeometry(d / 2, d / 2, h, 8, 1, false, 0, Math.PI), color, { pos: [w / 2 - d / 2, y + h / 2, 0] });
}

/**
 * A White City block: stacked white floors with one rounded corner, a wide roof slab, ribbon
 * windows, and (for near blocks) half-round balconies, portholes, air-conditioner boxes and pilotis.
 * The roof carries the Israeli rooftop kit: white water tanks, a tilted black solar panel, a TV dish
 * and a lift box.
 * @param floors - storeys (3 to 5 in the study)
 * @param w - width
 * @param d - depth
 * @param wall - wall tone
 * @param detail - balconies, portholes, air-conditioner boxes (near blocks only)
 * @param flip - mirror which end is rounded
 * @returns model about 0.14 * floors + 0.3 tall
 */
export function whiteCityBlock(floors: number, w: number, d: number, wall: string, detail: boolean, flip = false): BackdropModel {
  return model((s, g) => {
    const fh = 0.14;
    const front = d / 2 + 0.004;
    const base = detail ? 0.12 : 0;
    // Pilotis: open ground floor on thin columns with a dark recess, only worth it on near blocks.
    if (detail) {
      for (const x of [-0.38, -0.13, 0.13, 0.38]) s.add(cyl(0.014, 0.014, base, 5), TLV.white, { pos: [x * w, base / 2, d * 0.32] });
      s.add(new THREE.BoxGeometry(w * 0.9, base, d * 0.5), TLV.ribbon, { pos: [0, base / 2, -d * 0.1] });
    }
    for (let i = 0; i < floors; i++) {
      const y = base + i * fh;
      pillSlab(s, w, fh, d, wall, y, flip, !flip);
      // One long ribbon window per floor with a thin white sill under it.
      s.add(new THREE.BoxGeometry(w * 0.78, fh * 0.34, 0.01), TLV.ribbon, { pos: [0, y + fh * 0.58, front] });
      // Lights on behind some of the ribbon windows, in a few sections of the strip.
      if (pick(i, 0, floors + w * 10) < 0.5) litWindows(g, { rows: 1, cols: 4, w: w * 0.78, rowH: fh, y0: y + fh * 0.41, z: front + 0.008, winW: w * 0.78 * 0.2, winH: fh * 0.3, share: 1, salt: i + floors * 3 + w * 10 });
      s.add(new THREE.BoxGeometry(w * 0.82, 0.012, 0.03), TLV.white, { pos: [0, y + fh * 0.38, front + 0.006] });
      if (detail) {
        // Half-round balcony ring on the rounded corner, alternating sides floor by floor.
        const side = (i % 2 === 0) !== flip ? 1 : -1;
        s.add(new THREE.CylinderGeometry(d * 0.62, d * 0.62, 0.02, 10, 1, false, side > 0 ? 0 : Math.PI, Math.PI), TLV.white, { pos: [side * (w / 2 - d / 2), y + 0.012, 0] });
        // Small grey air-conditioner boxes hung under the window.
        for (const x of [-0.3, 0.12, 0.34]) s.add(new THREE.BoxGeometry(0.06, 0.035, 0.035), TLV.ac, { pos: [x * w, y + fh * 0.22, front + 0.02] });
        if (i === 0) s.add(new THREE.CircleGeometry(0.028, 8), TLV.ribbon, { pos: [w * 0.4, y + fh * 0.55, front + 0.008] });
      }
    }
    const top = base + floors * fh;
    // Wide flat roof slab, and the rooftop kit.
    s.add(new THREE.BoxGeometry(w + 0.04, 0.025, d + 0.05), TLV.white, { pos: [0, top + 0.012, 0] });
    for (const x of [-0.3, -0.18, -0.06]) {
      s.add(cyl(0.035, 0.035, 0.07, 7), TLV.tank, { pos: [x * w, top + 0.075, -d * 0.15] });
      s.add(cyl(0.006, 0.006, 0.04, 4), TLV.steel, { pos: [x * w, top + 0.04, -d * 0.15] });
    }
    s.add(new THREE.BoxGeometry(0.16, 0.012, 0.1), TLV.panel, { pos: [w * 0.18, top + 0.06, 0.05], rot: [0.6, 0, 0] });
    s.add(new THREE.BoxGeometry(0.1, 0.07, 0.09), wall, { pos: [w * 0.4, top + 0.06, -d * 0.1] });
    s.add(cyl(0.001, 0.035, 0.02, 7), TLV.concrete, { pos: [w * 0.05, top + 0.14, -d * 0.2], rot: [0.7, 0.5, 0] });
    s.add(cyl(0.004, 0.004, 0.1, 4), TLV.steel, { pos: [w * 0.05, top + 0.08, -d * 0.2] });
  });
}

/**
 * One tower of the Azrieli Centre: round (cylinder, flat top), square (a slight lean to the top
 * edge) or triangle (a prism with a small pyramid cap). Blue-grey glass with thin horizontal grid
 * bands only. Heights follow the study: 1 : 0.9 : 0.8 (model heights 3.0, 2.7, 2.4).
 * @param kind - which tower
 * @returns model
 */
export function azrieliTower(kind: 'round' | 'square' | 'triangle'): BackdropModel {
  return model((s, g) => {
    const grid: Paint = bands(TLV.glass, TLV.glassDark, 0.09, 'y');
    if (kind === 'round') {
      s.add(cyl(0.34, 0.34, 3.0, 14), grid, { pos: [0, 1.5, 0] });
      // Lit storeys wrap the cylinder: small panes placed round the front half, each turned to face outward.
      for (let i = 0; i < 28; i++) {
        if (pick(i, 0, 3) >= 0.4) continue;
        for (let j = 0; j < 9; j++) {
          if (pick(i, j + 1, 3) >= 0.75) continue;
          const a = ((j + 0.5) / 9 - 0.5) * Math.PI * 0.9;
          g.add(new THREE.PlaneGeometry(0.1, 0.06), pick(j, i, 8) < 0.8 ? WINDOW_WARM : WINDOW_COOL, { pos: [Math.sin(a) * 0.343, 0.15 + i * 0.1, Math.cos(a) * 0.343], rot: [0, a, 0] });
        }
      }
      s.add(cyl(0.36, 0.36, 0.08, 14), TLV.glassDark, { pos: [0, 3.04, 0] });
      s.add(cyl(0.38, 0.38, 0.1, 14), TLV.concrete, { pos: [0, 0.05, 0] });
    } else if (kind === 'square') {
      s.add(new THREE.BoxGeometry(0.66, 2.7, 0.66), grid, { pos: [0, 1.35, 0] });
      litWindows(g, { rows: 26, cols: 6, w: 0.62, rowH: 0.1, y0: 0.15, z: 0.334, winW: 0.08, winH: 0.06, share: 0.4, salt: 11 });
      // The roof edge leans toward the viewer: a wedge on top.
      s.add(new THREE.BoxGeometry(0.68, 0.1, 0.5), TLV.glassDark, { pos: [0, 2.72, 0.06], rot: [0.25, 0, 0] });
      s.add(new THREE.BoxGeometry(0.72, 0.1, 0.72), TLV.concrete, { pos: [0, 0.05, 0] });
    } else {
      const prism = new THREE.CylinderGeometry(0.42, 0.42, 2.4, 3);
      s.add(prism, grid, { pos: [0, 1.2, 0], rot: [0, Math.PI / 2, 0] });
      s.add(new THREE.ConeGeometry(0.44, 0.34, 3), TLV.glassDark, { pos: [0, 2.57, 0], rot: [0, Math.PI / 2, 0] });
      s.add(cyl(0.44, 0.44, 0.1, 3), TLV.concrete, { pos: [0, 0.05, 0], rot: [0, Math.PI / 2, 0] });
    }
  });
}

/**
 * A plain glass high-rise of the far skyline: a flat-topped box with horizontal bands.
 * @param floors - storeys (25 to 40 in the study; the model reads as a slab)
 * @param w - width
 * @param tint - glass paint
 * @returns model
 */
export function glassSlab(floors: number, w: number, tint: string = TLV.glass): BackdropModel {
  return model((s, g) => {
    const h = floors * 0.07;
    s.add(new THREE.BoxGeometry(w, h, w * 0.8), bands(tint, TLV.glassDark, 0.14, 'y'), { pos: [0, h / 2, 0] });
    litWindows(g, { rows: floors, cols: 5, w: w * 0.9, rowH: 0.07, y0: 0.02, z: w * 0.4 + 0.004, winW: w * 0.14, winH: 0.036, share: 0.3, salt: floors * 7 + w * 100 });
    s.add(new THREE.BoxGeometry(w * 0.6, 0.06, w * 0.5), TLV.concrete, { pos: [0, h + 0.03, 0] });
  });
}

/**
 * A tower crane on the skyline: mast, jib, counter-jib and a hook line.
 * @returns model, about 1.6 tall
 */
export function crane(): BackdropModel {
  return model((s) => {
    s.add(new THREE.BoxGeometry(0.04, 1.5, 0.04), TLV.yellow, { pos: [0, 0.75, 0] });
    s.add(new THREE.BoxGeometry(1.0, 0.035, 0.035), TLV.yellow, { pos: [0.2, 1.52, 0] });
    s.add(new THREE.BoxGeometry(0.08, 0.06, 0.06), TLV.steel, { pos: [-0.28, 1.46, 0] });
    s.add(new THREE.BoxGeometry(0.008, 0.3, 0.008), TLV.steel, { pos: [0.55, 1.37, 0] });
  });
}

/**
 * A beachfront hotel: a chunky slab of 8 to 14 storeys with stepped terraces on top; `striped`
 * makes the multicoloured one (teal, blue, orange and yellow bands).
 * @param floors - storeys
 * @param w - width
 * @param wall - wall paint, or 'striped'
 * @returns model
 */
export function hotelSlab(floors: number, w: number, wall: string): BackdropModel {
  return model((s, g) => {
    const h = floors * 0.1;
    const d = w * 0.55;
    const paint: Paint = wall === 'striped' ? bands(TLV.teal, TLV.yellow, 0.22, 'y') : bands(wall, TLV.cream, 0.1, 'y');
    s.add(new THREE.BoxGeometry(w, h, d), paint, { pos: [0, h / 2, 0] });
    litWindows(g, { rows: floors, cols: 6, w: w * 0.88, rowH: 0.1, y0: 0.02, z: d / 2 + 0.004, winW: w * 0.1, winH: 0.05, share: 0.45, salt: floors * 5 + w * 90 });
    if (wall === 'striped') s.add(new THREE.BoxGeometry(w * 1.001, h * 0.34, d * 1.002), bands(TLV.blue, TLV.orange, 0.22, 'y'), { pos: [0, h * 0.5, 0] });
    s.add(new THREE.BoxGeometry(w * 0.75, h * 0.14, d * 0.8), TLV.white, { pos: [0, h + h * 0.07, -d * 0.1] });
    s.add(new THREE.BoxGeometry(w * 0.45, h * 0.12, d * 0.6), TLV.cream, { pos: [0, h + h * 0.2, -d * 0.15] });
  });
}

/**
 * A row of beach plastic chairs, orange and red, all facing the sea (-z).
 * @param n - chairs
 * @returns model about 0.1 per chair wide
 */
export function chairRow(n: number): BackdropModel {
  return model((s) => {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.1;
      const c = i % 3 === 1 ? TLV.chairRed : TLV.chairOrange;
      s.add(new THREE.BoxGeometry(0.075, 0.03, 0.08), c, { pos: [x, 0.07, 0] });
      s.add(new THREE.BoxGeometry(0.075, 0.09, 0.02), c, { pos: [x, 0.115, 0.05], rot: [-0.3, 0, 0] });
      s.add(new THREE.BoxGeometry(0.014, 0.06, 0.014), TLV.white, { pos: [x - 0.03, 0.03, 0.02] });
      s.add(new THREE.BoxGeometry(0.014, 0.06, 0.014), TLV.white, { pos: [x + 0.03, 0.03, 0.02] });
    }
  });
}

/**
 * Smooth round stone seat blobs of the port deck.
 * @returns model, three squashed lumps
 */
export function stoneBlobs(): BackdropModel {
  return model((s) => {
    for (const [x, z, r] of [[-0.16, 0, 0.1], [0.04, 0.06, 0.13], [0.22, -0.04, 0.09]] as const) s.add(sphere(r, 8, 5), TLV.stone, { pos: [x, r * 0.3, z], scale: [1, 0.55, 1] });
  });
}

/**
 * A small shade hut: four poles and a woven pyramid roof.
 * @returns model, about 0.5 wide
 */
export function shadeHut(): BackdropModel {
  return model((s) => {
    for (const x of [-0.2, 0.2]) for (const z of [-0.16, 0.16]) s.add(cyl(0.012, 0.014, 0.4, 4), TLV.woodDark, { pos: [x, 0.2, z] });
    s.add(cyl(0.02, 0.36, 0.16, 4), TLV.wood, { pos: [0, 0.48, 0], rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.8] });
    s.add(rbox(0.3, 0.025, 0.14, 0.005), TLV.white, { pos: [0, 0.07, 0] });
  });
}

/**
 * The light-rail tram: a long white capsule with a red stripe, a dark window band and a pantograph.
 * @returns model about 2 long
 */
export function tram(): BackdropModel {
  return model((s) => {
    s.add(rbox(2.0, 0.22, 0.2, 0.05), TLV.tram, { pos: [0, 0.2, 0] });
    s.add(new THREE.BoxGeometry(1.96, 0.05, 0.205), TLV.red, { pos: [0, 0.14, 0] });
    s.add(new THREE.BoxGeometry(1.8, 0.07, 0.205), TLV.ribbon, { pos: [0, 0.25, 0] });
    s.add(new THREE.BoxGeometry(0.2, 0.02, 0.16), TLV.steel, { pos: [0.4, 0.33, 0] });
    s.add(new THREE.BoxGeometry(0.01, 0.5, 0.01), TLV.steel, { pos: [-0.5, 0.55, 0] });
  });
}

/**
 * A promenade pole with a warm lamp on a bracket (glows as the lamps switch on).
 * @returns model, about 0.9 tall
 */
export function promLamp(): BackdropModel {
  return model((s, g) => {
    s.add(cyl(0.014, 0.02, 0.9, 5), TLV.navy, { pos: [0, 0.45, 0] });
    s.add(new THREE.BoxGeometry(0.16, 0.02, 0.02), TLV.navy, { pos: [0.06, 0.9, 0] });
    g.add(sphere(0.04, 6, 4), TLV.lamp, { pos: [0.14, 0.87, 0] });
  });
}
